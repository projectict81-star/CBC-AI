import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  ALL_ADMIN_PERMISSIONS,
  APPROVED_TEXT_MODELS,
  APPROVED_VOICE_MODELS,
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  DEFAULT_AI_PLATFORM_CONFIG,
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_PLATFORM_CUSTOMIZATION,
  FEATURE_KEYS,
  hasAdminPermission,
  type AdminPermission,
  type AdminRoleId,
  type AiPlatformConfig,
  type FeatureFlagsMap,
  type FeatureKey,
  type PlatformCustomizationConfig,
} from '../src/shared/adminControlTypes.ts';
import { getAllowedOrigins } from './authVerify.ts';
import { executeWithResilience, getAiDiagnostics } from './aiEngine.ts';

// =========================================================================
// Real Live Server-Side Telemetry (never fabricated)
// =========================================================================

const serverStartedAt = Date.now();

interface FeatureCounter {
  requests: number;
  failures: number;
  totalLatencyMs: number;
  voiceSessions: number;
}

interface DailyCounter {
  requests: number;
  failures: number;
  voiceSessions: number;
}

interface RecentErrorEntry {
  timestamp: string;
  feature: string;
  kind: string;
  message: string;
}

const featureCounters = new Map<string, FeatureCounter>();
const dailyCounters = new Map<string, DailyCounter>();
const recentErrors: RecentErrorEntry[] = [];
const dailyUserAiUsage = new Map<string, { day: string; count: number }>();

let totalRequests = 0;
let totalFailures = 0;
let totalVoiceSessions = 0;
let activeVoiceSessionsCount = 0;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function recordAiUsageEvent(event: {
  feature: string;
  ok: boolean;
  latencyMs?: number;
  errorKind?: string;
  errorMessage?: string;
  isVoiceSession?: boolean;
}) {
  const day = todayKey();
  const f = featureCounters.get(event.feature) || {
    requests: 0,
    failures: 0,
    totalLatencyMs: 0,
    voiceSessions: 0,
  };
  const d = dailyCounters.get(day) || { requests: 0, failures: 0, voiceSessions: 0 };

  f.requests += 1;
  d.requests += 1;
  totalRequests += 1;

  if (typeof event.latencyMs === 'number' && Number.isFinite(event.latencyMs)) {
    f.totalLatencyMs += Math.max(0, event.latencyMs);
  }
  if (event.isVoiceSession) {
    f.voiceSessions += 1;
    d.voiceSessions += 1;
    totalVoiceSessions += 1;
  }
  if (!event.ok) {
    f.failures += 1;
    d.failures += 1;
    totalFailures += 1;
    recentErrors.unshift({
      timestamp: new Date().toISOString(),
      feature: event.feature,
      kind: event.errorKind || 'ERROR',
      message: (event.errorMessage || 'Request failed').slice(0, 180),
    });
    if (recentErrors.length > 40) recentErrors.length = 40;
  }

  featureCounters.set(event.feature, f);
  dailyCounters.set(day, d);

  // Retain up to 31 days
  if (dailyCounters.size > 31) {
    const oldest = [...dailyCounters.keys()].sort()[0];
    if (oldest) dailyCounters.delete(oldest);
  }
}

export function setActiveVoiceSessionsCount(count: number) {
  activeVoiceSessionsCount = Math.max(0, count);
}

// =========================================================================
// Live Server-Enforced Feature Flags, AI Config & Customization State
// =========================================================================

let runtimeFeatureFlags: FeatureFlagsMap = JSON.parse(JSON.stringify(DEFAULT_FEATURE_FLAGS));
let runtimeAiConfig: AiPlatformConfig = JSON.parse(JSON.stringify(DEFAULT_AI_PLATFORM_CONFIG));
let runtimeCustomization: PlatformCustomizationConfig = JSON.parse(
  JSON.stringify(DEFAULT_PLATFORM_CUSTOMIZATION)
);

export function getRuntimeFeatureFlags(): FeatureFlagsMap {
  return runtimeFeatureFlags;
}

export function getRuntimeAiConfig(): AiPlatformConfig {
  return runtimeAiConfig;
}

export function isFeatureEnabledServer(key: FeatureKey): boolean {
  if (runtimeCustomization.maintenanceEnabled) return false;
  return runtimeFeatureFlags[key]?.enabled !== false;
}

export function checkUserDailyAiCap(uid: string): { allowed: boolean; limit: number; used: number } {
  const limit = runtimeAiConfig.dailyAiRequestsPerUser || 120;
  const day = todayKey();
  const prev = dailyUserAiUsage.get(uid);
  const current = prev && prev.day === day ? prev : { day, count: 0 };
  if (current.count >= limit) {
    return { allowed: false, limit, used: current.count };
  }
  current.count += 1;
  dailyUserAiUsage.set(uid, current);
  if (dailyUserAiUsage.size > 5000) {
    for (const [k, v] of dailyUserAiUsage.entries()) {
      if (v.day !== day) dailyUserAiUsage.delete(k);
    }
  }
  return { allowed: true, limit, used: current.count };
}

/** Express middleware enforcing feature flags and maintenance mode on backend endpoints. */
export function requireFeatureEnabled(featureKey: FeatureKey) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (runtimeCustomization.maintenanceEnabled) {
      return res.status(503).json({
        error:
          runtimeCustomization.maintenanceMessage ||
          'Uganda CBC AI is currently undergoing scheduled maintenance. Please check back shortly.',
        errorKind: 'MAINTENANCE_MODE',
        retryable: true,
      });
    }
    const cfg = runtimeFeatureFlags[featureKey];
    if (cfg && !cfg.enabled) {
      return res.status(503).json({
        error: cfg.disabledMessage || `${cfg.label} is temporarily disabled by an administrator.`,
        errorKind: 'FEATURE_DISABLED',
        retryable: false,
      });
    }
    return next();
  };
}

/** Express middleware enforcing per-user daily AI limits configured in AI Management Centre. */
export function enforceDailyAiCapMiddleware(req: Request, res: Response, next: NextFunction) {
  const uid = req.authUser?.uid;
  if (!uid) return next();
  const check = checkUserDailyAiCap(uid);
  if (!check.allowed) {
    return res.status(429).json({
      error: `Daily AI request limit reached (${check.used}/${check.limit}). Please try again tomorrow.`,
      errorKind: 'DAILY_LIMIT',
      retryable: false,
    });
  }
  return next();
}

// =========================================================================
// Server-Side Granular Admin Role Resolution (Zero firebase-admin / IAM)
// =========================================================================

let cachedFirebaseMeta: { projectId: string; databaseId: string } | null = null;

function getFirebaseMeta(): { projectId: string; databaseId: string } | null {
  if (cachedFirebaseMeta) return cachedFirebaseMeta;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    const projectId = String(raw.projectId || '').trim();
    const databaseId = String(raw.firestoreDatabaseId || '(default)').trim();
    if (!projectId) return null;
    cachedFirebaseMeta = { projectId, databaseId };
    return cachedFirebaseMeta;
  } catch {
    return null;
  }
}

const VALID_ADMIN_ROLES: AdminRoleId[] = [
  'super_admin',
  'user_manager',
  'content_manager',
  'ai_manager',
  'community_moderator',
  'curriculum_manager',
  'analytics_viewer',
  'technical_admin',
];

/**
 * Resolves the caller's administrative role server-side using either the verified
 * bootstrapped Super Admin email or a Firestore REST API read authenticated with
 * the caller's OWN verified Firebase ID token (governed by firestore.rules).
 */
async function resolveCallerAdminRole(req: Request): Promise<AdminRoleId | null> {
  const user = req.authUser;
  if (!user || !user.emailVerified) return null;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_SUPER_ADMIN_EMAIL) {
    return 'super_admin';
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const meta = getFirebaseMeta();
  if (!meta) return null;

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      meta.projectId
    )}/databases/${encodeURIComponent(meta.databaseId)}/documents/adminRoles/${encodeURIComponent(
      user.uid
    )}`;
    const res = await fetch(url, {
      headers: { Authorization: authHeader },
      signal: ac.signal,
    });
    if (res.ok) {
      const json = (await res.json()) as {
        fields?: { role?: { stringValue?: string }; active?: { booleanValue?: boolean } };
      };
      const roleRaw = json.fields?.role?.stringValue as AdminRoleId | undefined;
      const isActive = json.fields?.active?.booleanValue !== false;
      if (isActive && roleRaw && VALID_ADMIN_ROLES.includes(roleRaw)) {
        return roleRaw;
      }
    }
    // Legacy admins/{uid} compatibility (maps to super_admin)
    const legacyUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      meta.projectId
    )}/databases/${encodeURIComponent(meta.databaseId)}/documents/admins/${encodeURIComponent(
      user.uid
    )}`;
    const legacyRes = await fetch(legacyUrl, {
      headers: { Authorization: authHeader },
      signal: ac.signal,
    });
    if (legacyRes.ok) {
      return 'super_admin';
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function requireAdminPermission(permission: AdminPermission) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.', retryable: false });
    }
    const role = await resolveCallerAdminRole(req);
    if (!role || !hasAdminPermission(role, permission)) {
      return res.status(403).json({
        error: 'You do not have permission to perform this administrative action.',
        errorKind: 'FORBIDDEN',
        retryable: false,
      });
    }
    (req as Request & { adminRole?: AdminRoleId }).adminRole = role;
    return next();
  };
}

// =========================================================================
// Validation Schemas
// =========================================================================

const FeatureFlagSchema = z.object({
  enabled: z.boolean(),
  label: z.string().min(2).max(80),
  description: z.string().max(240),
  disabledMessage: z.string().max(300),
  maxDailyPerUser: z.number().int().min(0).max(5000),
});

const FeatureFlagsPayloadSchema = z.object({
  flags: z.record(z.enum(FEATURE_KEYS as [FeatureKey, ...FeatureKey[]]), FeatureFlagSchema),
});

const AiPlatformConfigSchema = z.object({
  primaryTextModel: z.enum(APPROVED_TEXT_MODELS),
  fallbackTextModel: z.enum(APPROVED_TEXT_MODELS),
  voiceLiveModel: z.enum(APPROVED_VOICE_MODELS),
  dailyAiRequestsPerUser: z.number().int().min(5).max(5000),
  dailyVoiceSessionsPerUser: z.number().int().min(1).max(500),
  maxRequestsPerMinutePerUser: z.number().int().min(2).max(200),
  estimatedCostPer1kTextUsd: z.number().min(0).max(100),
  estimatedCostPerVoiceSessionUsd: z.number().min(0).max(50),
  instructions: z.object({
    tutor: z.string().min(20).max(3000),
    voice_tutor: z.string().min(20).max(3000),
    teacher: z.string().min(20).max(3000),
    exam: z.string().min(20).max(3000),
  }),
});

const CustomizationSchema = z.object({
  brandName: z.string().min(2).max(80),
  tagline: z.string().max(160),
  homepageBannerEnabled: z.boolean(),
  homepageBannerText: z.string().max(320),
  homepageBannerTone: z.enum(['info', 'success', 'warning']),
  featureAnnouncementEnabled: z.boolean(),
  featureAnnouncementText: z.string().max(240),
  maintenanceEnabled: z.boolean(),
  maintenanceMessage: z.string().max(320),
  hiddenNavKeys: z.array(z.string().max(40)).max(20),
});

const PromptTestSchema = z.object({
  model: z.enum(APPROVED_TEXT_MODELS).default('gemini-3.5-flash-lite'),
  systemInstruction: z.string().min(10).max(4000),
  samplePrompt: z.string().min(3).max(2000),
});

async function fetchPublicPlatformConfigDoc(
  meta: { projectId: string; databaseId: string },
  docId: 'features' | 'customization'
): Promise<unknown | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 5000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      meta.projectId
    )}/databases/${encodeURIComponent(meta.databaseId)}/documents/platformConfig/${encodeURIComponent(
      docId
    )}`;
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      fields?: { payloadJson?: { stringValue?: string } };
    };
    const raw = json.fields?.payloadJson?.stringValue;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Hydrates public, non-sensitive platformConfig/features and
 * platformConfig/customization documents from Firestore on server startup
 * (public read permitted in firestore.rules; zero firebase-admin or IAM required).
 */
export async function hydratePlatformConfigFromFirestore(): Promise<void> {
  const meta = getFirebaseMeta();
  if (!meta) return;

  const restored: string[] = [];
  const [featuresRaw, customizationRaw] = await Promise.all([
    fetchPublicPlatformConfigDoc(meta, 'features'),
    fetchPublicPlatformConfigDoc(meta, 'customization'),
  ]);

  if (featuresRaw && typeof featuresRaw === 'object') {
    const parsedFlags = FeatureFlagsPayloadSchema.safeParse({ flags: featuresRaw });
    if (parsedFlags.success) {
      runtimeFeatureFlags = {
        ...runtimeFeatureFlags,
        ...parsedFlags.data.flags,
      };
      restored.push('features');
    }
  }

  if (customizationRaw && typeof customizationRaw === 'object') {
    const parsedCustom = CustomizationSchema.safeParse(customizationRaw);
    if (parsedCustom.success) {
      runtimeCustomization = {
        ...runtimeCustomization,
        ...parsedCustom.data,
      };
      restored.push('customization');
    }
  }

  if (restored.length > 0) {
    console.log(`Hydrated platform config from Firestore: ${restored.join(', ')}`);
  }
}

export function registerAdminControlRoutes(
  app: Express,
  deps: {
    ai: GoogleGenAI;
    requireSameOrigin: (req: Request, res: Response, next: NextFunction) => unknown;
    requireAuth: (req: Request, res: Response, next: NextFunction) => unknown;
    aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => unknown;
    sendClassifiedError: (res: Response, err: unknown) => unknown;
  }
) {
  // Public non-sensitive runtime feature flags & customization for app shell
  app.get('/api/platform/config', (_req: Request, res: Response) => {
    return res.json({
      features: runtimeFeatureFlags,
      customization: runtimeCustomization,
      maintenanceMode: runtimeCustomization.maintenanceEnabled,
    });
  });

  // Returns verified caller's resolved server-side admin role & permissions
  app.get(
    '/api/admin/me',
    deps.requireSameOrigin,
    deps.requireAuth,
    async (req: Request, res: Response) => {
      const role = await resolveCallerAdminRole(req);
      if (!role) {
        return res.json({ isAdmin: false, role: null, permissions: [] });
      }
      const permissions =
        role === 'super_admin'
          ? ALL_ADMIN_PERMISSIONS
          : ALL_ADMIN_PERMISSIONS.filter((p) => hasAdminPermission(role, p));
      return res.json({ isAdmin: true, role, permissions });
    }
  );

  // Syncs live feature flags to server-side enforcement
  app.post(
    '/api/admin/feature-flags',
    deps.requireSameOrigin,
    deps.requireAuth,
    requireAdminPermission('features.manage'),
    (req: Request, res: Response) => {
      const parsed = FeatureFlagsPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid feature flag configuration.', retryable: false });
      }
      runtimeFeatureFlags = {
        ...runtimeFeatureFlags,
        ...parsed.data.flags,
      };
      return res.json({ ok: true, features: runtimeFeatureFlags });
    }
  );

  // Syncs live AI models, caps & instructions to server-side state
  app.post(
    '/api/admin/ai-config',
    deps.requireSameOrigin,
    deps.requireAuth,
    requireAdminPermission('ai.manage'),
    (req: Request, res: Response) => {
      const parsed = AiPlatformConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid AI configuration payload.', retryable: false });
      }
      runtimeAiConfig = {
        ...parsed.data,
        updatedAtMs: Date.now(),
        updatedByUid: req.authUser?.uid || 'admin',
      };
      return res.json({ ok: true, aiConfig: runtimeAiConfig });
    }
  );

  // Syncs live platform customization & maintenance mode
  app.post(
    '/api/admin/customization',
    deps.requireSameOrigin,
    deps.requireAuth,
    requireAdminPermission('customization.manage'),
    (req: Request, res: Response) => {
      const parsed = CustomizationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid platform customization payload.', retryable: false });
      }
      runtimeCustomization = {
        ...parsed.data,
        updatedAtMs: Date.now(),
        updatedByUid: req.authUser?.uid || 'admin',
      };
      return res.json({ ok: true, customization: runtimeCustomization });
    }
  );

  // Real live server telemetry & AI cost estimate (no fabricated numbers)
  app.get(
    '/api/admin/telemetry',
    deps.requireSameOrigin,
    deps.requireAuth,
    requireAdminPermission('analytics.view'),
    (_req: Request, res: Response) => {
      const diag = getAiDiagnostics({
        primary: runtimeAiConfig.primaryTextModel,
        fallbacks: [runtimeAiConfig.fallbackTextModel, 'gemini-4-hydrogen'],
        tts: 'gemini-3.8-flash-lite-tts',
        transcribe: 'gemini-3.5-transcribe',
      });

      const usageByFeature: Record<
        string,
        { requests: number; failures: number; avgLatencyMs: number; estimatedCostUsd: number }
      > = {};
      let estimatedTotalCostUsd = 0;

      for (const [feature, c] of featureCounters.entries()) {
        const avgLatencyMs = c.requests > 0 ? Math.round(c.totalLatencyMs / c.requests) : 0;
        const textCost = (c.requests / 1000) * runtimeAiConfig.estimatedCostPer1kTextUsd;
        const voiceCost = c.voiceSessions * runtimeAiConfig.estimatedCostPerVoiceSessionUsd;
        const est = Number((textCost + voiceCost).toFixed(4));
        estimatedTotalCostUsd += est;
        usageByFeature[feature] = {
          requests: c.requests,
          failures: c.failures,
          avgLatencyMs,
          estimatedCostUsd: est,
        };
      }

      const dailyUsage = [...dailyCounters.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-30)
        .map(([date, c]) => ({
          date,
          requests: c.requests,
          failures: c.failures,
          voiceSessions: c.voiceSessions,
        }));

      return res.json({
        uptimeSec: Math.round((Date.now() - serverStartedAt) / 1000),
        generatedAt: new Date().toISOString(),
        totals: {
          requests: totalRequests,
          failures: totalFailures,
          cacheHits: diag.cache.hits,
          fallbackSwitches: diag.totals.fallbackSwitches,
          voiceSessions: totalVoiceSessions,
          activeVoiceSessions: activeVoiceSessionsCount,
        },
        usageByFeature,
        dailyUsage,
        estimatedTotalCostUsd: Number(estimatedTotalCostUsd.toFixed(4)),
        recentErrors: recentErrors.slice(0, 20),
        modelHealth: diag.modelStatus,
      });
    }
  );

  // Live Prompt Testing Sandbox (runs real Gemini call with draft instructions)
  app.post(
    '/api/admin/ai/test-prompt',
    deps.requireSameOrigin,
    deps.requireAuth,
    deps.aiRateLimitMiddleware,
    requireAdminPermission('ai.manage'),
    async (req: Request, res: Response) => {
      const parsed = PromptTestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid prompt test payload.', retryable: false });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
          retryable: false,
        });
      }
      const started = Date.now();
      try {
        const result = await executeWithResilience(deps.ai, {
          routeLabel: 'admin-prompt-test',
          primaryModel: parsed.data.model,
          fallbackModels: ['gemini-3.5-flash-lite', 'gemini-helium'],
          timeoutMs: 25_000,
          buildRequest: (model) => ({
            model,
            input: parsed.data.samplePrompt,
            system_instruction: parsed.data.systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
          }),
        });
        const latencyMs = Date.now() - started;
        recordAiUsageEvent({ feature: 'admin_prompt_test', ok: true, latencyMs });
        return res.json({
          output: result.interaction.output_text || 'No response generated.',
          modelUsed: result.modelUsed,
          latencyMs,
        });
      } catch (err) {
        recordAiUsageEvent({
          feature: 'admin_prompt_test',
          ok: false,
          latencyMs: Date.now() - started,
          errorKind: 'PROMPT_TEST_FAILED',
          errorMessage: err instanceof Error ? err.message : 'Prompt test failed',
        });
        return deps.sendClassifiedError(res, err);
      }
    }
  );

  // Real Security Posture Diagnostics (zero secrets leaked)
  app.get(
    '/api/admin/security-status',
    deps.requireSameOrigin,
    deps.requireAuth,
    requireAdminPermission('security.view'),
    (_req: Request, res: Response) => {
      const allowedOrigins = getAllowedOrigins();
      return res.json({
        geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        nodeEnv: process.env.NODE_ENV || 'development',
        trustProxyEnabled: true,
        corsAllowlistCount: allowedOrigins.length,
        corsAllowlist: allowedOrigins,
        authVerificationMode: 'Firebase ID Token (Google x509 RS256)',
        voiceAuthMode: 'Single-use 60s ephemeral WebSocket tickets',
        activeVoiceSessions: activeVoiceSessionsCount,
        rateLimitPerMinute: runtimeAiConfig.maxRequestsPerMinutePerUser,
        dailyAiCapPerUser: runtimeAiConfig.dailyAiRequestsPerUser,
        maintenanceMode: runtimeCustomization.maintenanceEnabled,
        mfaNote:
          'Multi-factor authentication (MFA) must be enabled in Firebase Console > Authentication > Sign-in method > Multi-factor authentication (requires Identity Platform upgrade on Firebase).',
      });
    }
  );
}
