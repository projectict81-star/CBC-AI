import { isLikelyStaticHost, resolveApiUrl } from '../shared/apiBase';
import type {
  AdminPermission,
  AdminRoleId,
  AdminTelemetrySnapshot,
  AiPlatformConfig,
  ApprovedTextModel,
  FeatureFlagsMap,
  PlatformCustomizationConfig,
} from '../shared/adminControlTypes';
import { auth } from './firebase';

export interface AdminMeResponse {
  isAdmin: boolean;
  role: AdminRoleId | null;
  permissions: AdminPermission[];
}

export interface PublicPlatformConfigResponse {
  features: FeatureFlagsMap;
  customization: PlatformCustomizationConfig;
  maintenanceMode: boolean;
}

export interface SecurityStatusResponse {
  geminiKeyConfigured: boolean;
  nodeEnv: string;
  trustProxyEnabled: boolean;
  corsAllowlistCount: number;
  corsAllowlist: string[];
  authVerificationMode: string;
  voiceAuthMode: string;
  activeVoiceSessions: number;
  rateLimitPerMinute: number;
  dailyAiCapPerUser: number;
  maintenanceMode: boolean;
  mfaNote: string;
}

async function getAuthHeaders(includeJson = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
  };
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(body.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return body as T;
}

export async function fetchPublicPlatformConfig(): Promise<PublicPlatformConfigResponse | null> {
  if (isLikelyStaticHost()) return null;
  try {
    const res = await fetch(resolveApiUrl('/api/platform/config'), { method: 'GET' });
    if (!res.ok) return null;
    return (await res.json()) as PublicPlatformConfigResponse;
  } catch {
    return null;
  }
}

export async function fetchAdminMe(): Promise<AdminMeResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(resolveApiUrl('/api/admin/me'), { method: 'GET', headers });
  return parseJsonOrThrow<AdminMeResponse>(res, 'Could not verify administrator permissions');
}

export async function syncFeatureFlagsToServer(flags: FeatureFlagsMap): Promise<{ ok: boolean; features: FeatureFlagsMap }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(resolveApiUrl('/api/admin/feature-flags'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ flags }),
  });
  return parseJsonOrThrow(res, 'Could not sync feature flags to the server');
}

export async function syncAiConfigToServer(
  config: Omit<AiPlatformConfig, 'updatedAtMs' | 'updatedByUid'>
): Promise<{ ok: boolean; aiConfig: AiPlatformConfig }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(resolveApiUrl('/api/admin/ai-config'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      primaryTextModel: config.primaryTextModel,
      fallbackTextModel: config.fallbackTextModel,
      voiceLiveModel: config.voiceLiveModel,
      dailyAiRequestsPerUser: config.dailyAiRequestsPerUser,
      dailyVoiceSessionsPerUser: config.dailyVoiceSessionsPerUser,
      maxRequestsPerMinutePerUser: config.maxRequestsPerMinutePerUser,
      estimatedCostPer1kTextUsd: config.estimatedCostPer1kTextUsd,
      estimatedCostPerVoiceSessionUsd: config.estimatedCostPerVoiceSessionUsd,
      instructions: config.instructions,
    }),
  });
  return parseJsonOrThrow(res, 'Could not sync AI configuration to the server');
}

export async function syncCustomizationToServer(
  config: Omit<PlatformCustomizationConfig, 'updatedAtMs' | 'updatedByUid'>
): Promise<{ ok: boolean; customization: PlatformCustomizationConfig }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(resolveApiUrl('/api/admin/customization'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      brandName: config.brandName,
      tagline: config.tagline,
      homepageBannerEnabled: config.homepageBannerEnabled,
      homepageBannerText: config.homepageBannerText,
      homepageBannerTone: config.homepageBannerTone,
      featureAnnouncementEnabled: config.featureAnnouncementEnabled,
      featureAnnouncementText: config.featureAnnouncementText,
      maintenanceEnabled: config.maintenanceEnabled,
      maintenanceMessage: config.maintenanceMessage,
      hiddenNavKeys: config.hiddenNavKeys,
    }),
  });
  return parseJsonOrThrow(res, 'Could not sync platform customization to the server');
}

export async function fetchAdminTelemetry(): Promise<AdminTelemetrySnapshot> {
  const headers = await getAuthHeaders();
  const res = await fetch(resolveApiUrl('/api/admin/telemetry'), { method: 'GET', headers });
  return parseJsonOrThrow<AdminTelemetrySnapshot>(res, 'Could not load server telemetry');
}

export async function testAdminPrompt(payload: {
  model: ApprovedTextModel;
  systemInstruction: string;
  samplePrompt: string;
}): Promise<{ output: string; modelUsed: string; latencyMs: number }> {
  const headers = await getAuthHeaders(true);
  const res = await fetch(resolveApiUrl('/api/admin/ai/test-prompt'), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Prompt test failed');
}

export async function fetchSecurityStatus(): Promise<SecurityStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(resolveApiUrl('/api/admin/security-status'), { method: 'GET', headers });
  return parseJsonOrThrow<SecurityStatusResponse>(res, 'Could not load security posture');
}
