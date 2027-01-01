import crypto from 'crypto';
import type { GoogleGenAI } from '@google/genai';

export type AiErrorKind =
  | 'CONFIG_ERROR'
  | 'RATE_LIMIT'
  | 'SEARCH_QUOTA_EXCEEDED'
  | 'TEMPORARY_FAILURE'
  | 'TIMEOUT'
  | 'BAD_REQUEST'
  | 'ABORTED'
  | 'OVERLOADED';

export class ClassifiedAiError extends Error {
  readonly kind: AiErrorKind;
  readonly httpStatus: number;
  readonly retryable: boolean;
  readonly retryAfterMs: number;
  readonly userMessage: string;

  constructor(opts: {
    kind: AiErrorKind;
    httpStatus: number;
    retryable: boolean;
    retryAfterMs?: number;
    userMessage: string;
    detail?: string;
  }) {
    super(opts.detail || opts.userMessage);
    this.kind = opts.kind;
    this.httpStatus = opts.httpStatus;
    this.retryable = opts.retryable;
    this.retryAfterMs = opts.retryAfterMs ?? 0;
    this.userMessage = opts.userMessage;
  }
}

export interface AiExecutionOptions {
  /** Primary preferred Gemini model (must be valid in @google/genai skill) */
  primaryModel: string;
  /** Ordered fallback models tried when primary hits 429, timeout, or 5xx */
  fallbackModels?: string[];
  /** Builds the interactions.create payload for a given model and whether web grounding is active */
  buildRequest: (model: string, allowWebSearch: boolean) => Record<string, any>;
  /** Whether the user requested live web grounding */
  wantsWebSearch?: boolean;
  /** Optional deterministic cache key (ONLY for public, stateless, non-image, non-private educational requests) */
  cacheKey?: string;
  /** Cache TTL in milliseconds (default 6 hours) */
  cacheTtlMs?: number;
  /** Per-attempt timeout in milliseconds */
  timeoutMs?: number;
  /** Maximum retry attempts per model for temporary failures */
  maxRetriesPerModel?: number;
  /** Optional client abort signal */
  abortSignal?: AbortSignal;
  /** Optional label for diagnostics */
  routeLabel: string;
}

export interface AiExecutionResult {
  interaction: any;
  modelUsed: string;
  cached: boolean;
  usedFallbackModel: boolean;
  webSearchSkippedDueToQuota: boolean;
  attempts: number;
  durationMs: number;
}

interface CacheEntry {
  value: {
    output_text: string;
    steps?: any[];
    webSources: Array<{ url: string; title: string }>;
    modelUsed: string;
  };
  expiresAt: number;
  createdAt: number;
}

interface ModelHealth {
  cooldownUntil: number;
  consecutiveRateLimits: number;
  consecutiveFailures: number;
  lastErrorKind: AiErrorKind | null;
  lastErrorAt: number | null;
  successCount: number;
  failureCount: number;
}

// =====================================================================
// CONFIGURATION (Tuned for shared free-tier Gemini API reliability)
// =====================================================================
const MAX_CONCURRENT_REQUESTS = 3;
const MAX_QUEUE_SIZE = 24;
const MIN_REQUEST_SPACING_MS = 120;
const MAX_CACHE_ENTRIES = 250;
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// Sliding window per-user / per-IP abuse protection
const IP_WINDOW_MS = 60_000;
const IP_MAX_REQUESTS_PER_WINDOW = 30;
const MAX_IP_BUCKETS = 2000;

// Web search grounding cooldown (shared across models because search quota is separate & often exhausted on free tier)
let searchGroundingCooldownUntil = 0;

// =====================================================================
// RUNTIME STATE
// =====================================================================
let activeCount = 0;
let lastDispatchAt = 0;
const waitQueue: Array<{
  resolve: () => void;
  reject: (err: Error) => void;
  signal?: AbortSignal;
}> = [];

const responseCache = new Map<string, CacheEntry>();
const inFlightPublic = new Map<string, Promise<AiExecutionResult>>();
const modelHealthMap = new Map<string, ModelHealth>();
const ipBuckets = new Map<string, number[]>();

const stats = {
  totalRequests: 0,
  cacheHits: 0,
  dedupHits: 0,
  fallbackSwitches: 0,
  searchQuotaFallbacks: 0,
  errorCounts: {} as Record<string, number>,
};

type AiTelemetrySink = (event: {
  feature: string;
  ok: boolean;
  latencyMs?: number;
  errorKind?: string;
  errorMessage?: string;
}) => void;

let telemetrySink: AiTelemetrySink | null = null;

export function setAiTelemetrySink(fn: AiTelemetrySink) {
  telemetrySink = fn;
}

function emitTelemetry(
  routeLabel: string,
  event: { ok: boolean; latencyMs?: number; errorKind?: string; errorMessage?: string }
) {
  if (!telemetrySink || routeLabel === 'admin-prompt-test') return;
  try {
    telemetrySink({ feature: routeLabel, ...event });
  } catch {
    // Telemetry must never break AI execution
  }
}

function getModelHealth(model: string): ModelHealth {
  let h = modelHealthMap.get(model);
  if (!h) {
    h = {
      cooldownUntil: 0,
      consecutiveRateLimits: 0,
      consecutiveFailures: 0,
      lastErrorKind: null,
      lastErrorAt: null,
      successCount: 0,
      failureCount: 0,
    };
    modelHealthMap.set(model, h);
  }
  return h;
}

function recordErrorStat(kind: AiErrorKind) {
  stats.errorCounts[kind] = (stats.errorCounts[kind] || 0) + 1;
}

export function buildPublicCacheKey(parts: unknown): string {
  const hash = crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  return `edu_v1_${hash}`;
}

export function extractRetryAfterMs(raw: string, err: any): number {
  // Check structured header if SDK exposes response headers
  const headerVal =
    err?.headers?.get?.('retry-after') ??
    err?.headers?.['retry-after'] ??
    err?.response?.headers?.get?.('retry-after');
  if (headerVal) {
    const secs = Number(headerVal);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(secs * 1000, 60_000);
    }
  }
  // Check "retry in 12.3s" / "retryDelay: 15s" patterns in message
  const match = raw.match(/retry(?:\s+in|\s+after|delay["']?\s*[:=]\s*["']?)[\s]*(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(Math.ceil(secs * 1000), 60_000);
    }
  }
  return 0;
}

export function classifyAiError(err: unknown, hadWebSearch: boolean): ClassifiedAiError {
  if (err instanceof ClassifiedAiError) return err;

  const anyErr = err as any;
  const statusNum = Number(anyErr?.status ?? anyErr?.statusCode ?? anyErr?.code ?? 0);
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (anyErr?.name === 'AbortError' || lower.includes('aborted by client')) {
    return new ClassifiedAiError({
      kind: 'ABORTED',
      httpStatus: 499,
      retryable: false,
      userMessage: 'Request was cancelled. Your question and attached files are still here.',
      detail: raw,
    });
  }

  if (lower.includes('request timed out') || lower.includes('timeout')) {
    return new ClassifiedAiError({
      kind: 'TIMEOUT',
      httpStatus: 504,
      retryable: true,
      userMessage:
        'The AI took longer than expected to reply. Please try again—your question and any uploaded images are preserved.',
      detail: raw,
    });
  }

  // Permanent configuration / authentication errors — NEVER retry blindly
  if (
    statusNum === 401 ||
    statusNum === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated')
  ) {
    return new ClassifiedAiError({
      kind: 'CONFIG_ERROR',
      httpStatus: 403,
      retryable: false,
      userMessage:
        'The AI service could not verify its server configuration. Please ask your administrator to check Settings > Secrets.',
      detail: raw,
    });
  }

  // Model not found (404) — do not retry same model, allow fallback if configured
  if (statusNum === 404 || lower.includes('not_found')) {
    return new ClassifiedAiError({
      kind: 'CONFIG_ERROR',
      httpStatus: 404,
      retryable: false,
      userMessage: 'The requested AI model is currently unavailable. Please try again shortly.',
      detail: raw,
    });
  }

  // Rate limit / quota exhaustion (check exact HTTP status 429 or explicit SDK error tokens)
  const isRateLimit =
    statusNum === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('exceeded your current quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    /\bhttp\s*429\b|\bstatus\s*[:=]?\s*429\b|^429\b/.test(lower);

  if (isRateLimit) {
    const retryAfterMs = extractRetryAfterMs(raw, anyErr);
    if (hadWebSearch) {
      return new ClassifiedAiError({
        kind: 'SEARCH_QUOTA_EXCEEDED',
        httpStatus: 429,
        retryable: true,
        retryAfterMs: retryAfterMs || 5 * 60_000,
        userMessage:
          'Live web search quota has been reached. Answering using curriculum knowledge instead.',
        detail: raw,
      });
    }
    return new ClassifiedAiError({
      kind: 'RATE_LIMIT',
      httpStatus: 429,
      retryable: true,
      retryAfterMs: retryAfterMs || 15_000,
      userMessage:
        'The AI service is busy right now because many requests arrived at once (or the current API quota has been reached). Please wait a few seconds and click Retry—your question and images are saved.',
      detail: raw,
    });
  }

  // Bad request (unrelated to key) — give accurate, helpful message instead of always blaming 4.5 MB images
  if (statusNum === 400 || lower.includes('invalid_argument')) {
    const isAudioIssue =
      lower.includes('audio') || lower.includes('speech') || lower.includes('transcrib');
    const isSizeIssue =
      lower.includes('too large') ||
      lower.includes('exceeds') ||
      lower.includes('token') ||
      lower.includes('payload') ||
      lower.includes('size') ||
      lower.includes('limit');

    let userMessage =
      'The AI could not process that request. Try clicking Clear Chat to remove older uploads, or retry with a shorter question.';
    if (isAudioIssue) {
      userMessage =
        'Your voice recording could not be processed. Please speak a bit closer to the microphone for 2–20 seconds and try again, or type your question.';
    } else if (isSizeIssue) {
      userMessage =
        'This chat or upload is too large for one request. Click "Clear Chat" to remove older messages/photos, then continue.';
    }

    return new ClassifiedAiError({
      kind: 'BAD_REQUEST',
      httpStatus: 400,
      retryable: false,
      userMessage,
      detail: raw,
    });
  }

  // Temporary upstream / network issues
  if (
    statusNum === 500 ||
    statusNum === 502 ||
    statusNum === 503 ||
    statusNum === 504 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('socket hang up') ||
    lower.includes('internal error')
  ) {
    return new ClassifiedAiError({
      kind: 'TEMPORARY_FAILURE',
      httpStatus: 503,
      retryable: true,
      retryAfterMs: 1500,
      userMessage:
        'The AI service is temporarily unavailable. Please try again in a moment—your question and images are still intact.',
      detail: raw,
    });
  }

  return new ClassifiedAiError({
    kind: 'TEMPORARY_FAILURE',
    httpStatus: 502,
    retryable: true,
    retryAfterMs: 1500,
    userMessage:
      'We could not complete your request right now. Please tap Retry—your question has not been lost.',
    detail: raw,
  });
}

// =====================================================================
// PER-IP SLIDING WINDOW LIMITER (Abuse protection)
// =====================================================================
export function checkIpRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = ip || 'unknown';
  const timestamps = (ipBuckets.get(key) || []).filter((ts) => now - ts < IP_WINDOW_MS);

  if (timestamps.length >= IP_MAX_REQUESTS_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((IP_WINDOW_MS - (now - oldest)) / 1000));
    ipBuckets.set(key, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  ipBuckets.set(key, timestamps);

  // Evict stale entries and enforce a hard cap to avoid unbounded memory growth
  if (ipBuckets.size > 500) {
    for (const [k, list] of ipBuckets.entries()) {
      const fresh = list.filter((ts) => now - ts < IP_WINDOW_MS);
      if (fresh.length === 0) ipBuckets.delete(k);
      else ipBuckets.set(k, fresh);
    }
  }
  while (ipBuckets.size > MAX_IP_BUCKETS) {
    const oldestKey = ipBuckets.keys().next().value;
    if (!oldestKey) break;
    ipBuckets.delete(oldestKey);
  }
  return { allowed: true, retryAfterSec: 0 };
}

// =====================================================================
// CONTROLLED CONCURRENCY QUEUE
// =====================================================================
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(new Error('Aborted by client'));
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      reject(new Error('Aborted by client'));
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function acquireSlot(signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new Error('Aborted by client');
  }
  if (activeCount < MAX_CONCURRENT_REQUESTS) {
    activeCount++;
    const gap = MIN_REQUEST_SPACING_MS - (Date.now() - lastDispatchAt);
    if (gap > 0) {
      await sleep(gap, signal).catch((e) => {
        releaseSlot();
        throw e;
      });
    }
    lastDispatchAt = Date.now();
    return;
  }

  if (waitQueue.length >= MAX_QUEUE_SIZE) {
    throw new ClassifiedAiError({
      kind: 'OVERLOADED',
      httpStatus: 503,
      retryable: true,
      retryAfterMs: 3000,
      userMessage:
        'Several learners are asking questions at the exact same moment. Please wait a few seconds and retry.',
    });
  }

  await new Promise<void>((resolve, reject) => {
    const entry = {
      resolve: () => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      },
      reject: (err: Error) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
      signal,
    };
    const onAbort = () => {
      const idx = waitQueue.indexOf(entry);
      if (idx >= 0) waitQueue.splice(idx, 1);
      reject(new Error('Aborted by client'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    waitQueue.push(entry);
  });

  const gap = MIN_REQUEST_SPACING_MS - (Date.now() - lastDispatchAt);
  if (gap > 0) {
    await sleep(gap, signal).catch((e) => {
      releaseSlot();
      throw e;
    });
  }
  lastDispatchAt = Date.now();
}

function releaseSlot() {
  activeCount = Math.max(0, activeCount - 1);
  while (waitQueue.length > 0 && activeCount < MAX_CONCURRENT_REQUESTS) {
    const next = waitQueue.shift()!;
    if (next.signal?.aborted) {
      next.reject(new Error('Aborted by client'));
      continue;
    }
    activeCount++;
    next.resolve();
    break;
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`));
      }
    }, timeoutMs);

    const onAbort = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('Aborted by client'));
      }
    };

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }

    promise.then(
      (val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          cleanup();
          resolve(val);
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          cleanup();
          reject(err);
        }
      }
    );
  });
}

function readCache(key: string): CacheEntry['value'] | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  // Refresh LRU ordering
  responseCache.delete(key);
  responseCache.set(key, entry);
  return entry.value;
}

function writeCache(key: string, value: CacheEntry['value'], ttlMs: number) {
  if (!value.output_text || value.output_text.trim().length < 10) return;
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    value,
    createdAt: Date.now(),
    expiresAt: Date.now() + ttlMs,
  });
}

export function extractCitationsFromInteraction(interaction: any): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const results: Array<{ url: string; title: string }> = [];
  for (const step of interaction?.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string' && !seen.has(ann.url)) {
              try {
                const parsed = new URL(ann.url);
                if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
                const cleanUrl = parsed.toString();
                if (seen.has(cleanUrl)) continue;
                seen.add(cleanUrl);
                results.push({ url: cleanUrl, title: String(ann.title || cleanUrl).slice(0, 200) });
              } catch {
                // Skip invalid citation URLs
              }
            }
          }
        }
      }
    }
  }
  return results;
}

// =====================================================================
// MAIN RESILIENT EXECUTOR
// =====================================================================
export async function executeWithResilience(
  client: GoogleGenAI,
  opts: AiExecutionOptions
): Promise<AiExecutionResult> {
  stats.totalRequests++;
  const startedAt = Date.now();

  // 1. Safe public educational cache check
  if (opts.cacheKey) {
    const hit = readCache(opts.cacheKey);
    if (hit) {
      stats.cacheHits++;
      emitTelemetry(opts.routeLabel, { ok: true, latencyMs: Date.now() - startedAt });
      return {
        interaction: {
          output_text: hit.output_text,
          steps: hit.steps ?? [],
          __cachedSources: hit.webSources,
        },
        modelUsed: hit.modelUsed,
        cached: true,
        usedFallbackModel: hit.modelUsed !== opts.primaryModel,
        webSearchSkippedDueToQuota: false,
        attempts: 0,
        durationMs: Date.now() - startedAt,
      };
    }

    // 2. In-flight deduplication for identical public queries
    const existing = inFlightPublic.get(opts.cacheKey);
    if (existing) {
      stats.dedupHits++;
      const shared = await existing;
      return { ...shared, cached: true, durationMs: Date.now() - startedAt };
    }
  }

  const runCore = async (): Promise<AiExecutionResult> => {
    const candidates = [
      opts.primaryModel,
      ...(opts.fallbackModels || []).filter((m) => m !== opts.primaryModel),
    ];

    const now = Date.now();
    // Prioritize healthy (non-cooling-down) models while preserving preference order
    const orderedModels = [
      ...candidates.filter((m) => getModelHealth(m).cooldownUntil <= now),
      ...candidates.filter((m) => getModelHealth(m).cooldownUntil > now),
    ];

    let allowWebSearch = Boolean(opts.wantsWebSearch && Date.now() >= searchGroundingCooldownUntil);
    let webSearchSkippedDueToQuota = Boolean(opts.wantsWebSearch && !allowWebSearch);
    if (webSearchSkippedDueToQuota) {
      stats.searchQuotaFallbacks++;
    }

    const maxRetries = opts.maxRetriesPerModel ?? 1;
    let attempts = 0;
    let lastError: ClassifiedAiError | null = null;

    for (let mIdx = 0; mIdx < orderedModels.length; mIdx++) {
      const model = orderedModels[mIdx];
      const health = getModelHealth(model);

      for (let retry = 0; retry <= maxRetries; retry++) {
        if (opts.abortSignal?.aborted) {
          throw classifyAiError(new Error('Aborted by client'), false);
        }

        // Give web-search calls a short timeout so exhausted grounding quota degrades quickly;
        // once grounding is dropped, give the non-search attempt its normal timeout.
        const baseTimeout = allowWebSearch
          ? Math.min(opts.timeoutMs ?? 12_000, 12_000)
          : (opts.timeoutMs ?? (model === 'gemini-3.5-flash-lite' ? 25_000 : 35_000));

        attempts++;
        await acquireSlot(opts.abortSignal);
        try {
          const payload = opts.buildRequest(model, allowWebSearch);
          const interaction = await withTimeout(
            client.interactions.create(payload as any),
            baseTimeout,
            opts.abortSignal
          );

          // Success!
          health.successCount++;
          health.consecutiveFailures = 0;
          health.consecutiveRateLimits = 0;
          health.cooldownUntil = 0;

          const usedFallbackModel = model !== opts.primaryModel;
          if (usedFallbackModel) stats.fallbackSwitches++;

          // Save to safe public cache ONLY if caller explicitly opted in with a cacheKey
          // and we did not drop web search due to quota (so fresh search recovers after cooldown)
          if (opts.cacheKey && !webSearchSkippedDueToQuota && interaction?.output_text) {
            writeCache(
              opts.cacheKey,
              {
                output_text: interaction.output_text,
                steps: undefined, // Keep cache lean
                webSources: extractCitationsFromInteraction(interaction),
                modelUsed: model,
              },
              opts.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS
            );
          }

          const durationMs = Date.now() - startedAt;
          emitTelemetry(opts.routeLabel, { ok: true, latencyMs: durationMs });
          return {
            interaction,
            modelUsed: model,
            cached: false,
            usedFallbackModel,
            webSearchSkippedDueToQuota,
            attempts,
            durationMs,
          };
        } catch (err) {
          const classified = classifyAiError(err, allowWebSearch);
          lastError = classified;
          health.failureCount++;
          health.lastErrorKind = classified.kind;
          health.lastErrorAt = Date.now();
          recordErrorStat(classified.kind);

          // If cancelled by client, bail immediately
          if (classified.kind === 'ABORTED') {
            throw classified;
          }

          // Permanent API key / auth error — NEVER retry, NEVER switch models blindly
          if (classified.kind === 'CONFIG_ERROR' && classified.httpStatus === 403) {
            emitTelemetry(opts.routeLabel, {
              ok: false,
              latencyMs: Date.now() - startedAt,
              errorKind: classified.kind,
              errorMessage: classified.userMessage,
            });
            throw classified;
          }

          // Invalid input (400) — NEVER retry
          if (classified.kind === 'BAD_REQUEST') {
            emitTelemetry(opts.routeLabel, {
              ok: false,
              latencyMs: Date.now() - startedAt,
              errorKind: classified.kind,
              errorMessage: classified.userMessage,
            });
            throw classified;
          }

          // Web search grounding quota hit 429 or stalled internally retrying quota:
          // Disable web search temporarily & retry IMMEDIATELY without grounding!
          if (
            allowWebSearch &&
            (classified.kind === 'SEARCH_QUOTA_EXCEEDED' ||
              classified.kind === 'RATE_LIMIT' ||
              classified.kind === 'TIMEOUT')
          ) {
            searchGroundingCooldownUntil = Date.now() + Math.max(classified.retryAfterMs, 5 * 60_000);
            allowWebSearch = false;
            webSearchSkippedDueToQuota = true;
            stats.searchQuotaFallbacks++;
            retry--;
            continue;
          }

          // Model rate limit (429): set cooldown and move straight to next fallback model
          if (classified.kind === 'RATE_LIMIT') {
            health.consecutiveRateLimits++;
            const cooldownMs = Math.min(
              classified.retryAfterMs || 20_000 * health.consecutiveRateLimits,
              120_000
            );
            health.cooldownUntil = Date.now() + cooldownMs;
            // If we have another fallback model, jump to it immediately instead of stalling the student
            if (mIdx < orderedModels.length - 1) {
              break;
            }
          } else {
            health.consecutiveFailures++;
            if (classified.kind === 'TIMEOUT' || health.consecutiveFailures >= 2) {
              health.cooldownUntil = Date.now() + 30_000;
            }
            // If model 404s, switch to fallback immediately
            if (classified.httpStatus === 404) {
              break;
            }
          }

          // Exponential backoff with jitter before retrying the same model
          if (retry < maxRetries && classified.retryable) {
            const backoffMs =
              Math.min(1000 * Math.pow(2, retry), 4000) + Math.floor(Math.random() * 400);
            await sleep(backoffMs, opts.abortSignal);
          } else {
            break;
          }
        } finally {
          releaseSlot();
        }
      }
    }

    const finalError =
      lastError ||
      new ClassifiedAiError({
        kind: 'TEMPORARY_FAILURE',
        httpStatus: 503,
        retryable: true,
        userMessage: 'The AI service is temporarily unavailable. Please try again in a moment.',
      });
    emitTelemetry(opts.routeLabel, {
      ok: false,
      latencyMs: Date.now() - startedAt,
      errorKind: finalError.kind,
      errorMessage: finalError.userMessage,
    });
    throw finalError;
  };

  if (opts.cacheKey) {
    const promise = runCore().finally(() => {
      inFlightPublic.delete(opts.cacheKey!);
    });
    inFlightPublic.set(opts.cacheKey, promise);
    return promise;
  }

  return runCore();
}

export function getAiDiagnostics(configuredModels: {
  primary: string;
  fallbacks: string[];
  tts: string;
  transcribe: string;
}) {
  const now = Date.now();
  const modelStatus: Record<string, unknown> = {};
  for (const m of new Set([configuredModels.primary, ...configuredModels.fallbacks])) {
    const h = getModelHealth(m);
    modelStatus[m] = {
      status: h.cooldownUntil > now ? 'cooling_down' : 'ready',
      cooldownRemainingSec: h.cooldownUntil > now ? Math.ceil((h.cooldownUntil - now) / 1000) : 0,
      successCount: h.successCount,
      failureCount: h.failureCount,
      lastErrorKind: h.lastErrorKind,
    };
  }
  return {
    ok: true,
    apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    models: configuredModels,
    concurrency: {
      active: activeCount,
      max: MAX_CONCURRENT_REQUESTS,
      queued: waitQueue.length,
      maxQueue: MAX_QUEUE_SIZE,
    },
    cache: {
      entries: responseCache.size,
      maxEntries: MAX_CACHE_ENTRIES,
      hits: stats.cacheHits,
      dedupHits: stats.dedupHits,
    },
    webSearchGrounding: {
      status: now < searchGroundingCooldownUntil ? 'quota_cooldown' : 'available',
      cooldownRemainingSec:
        now < searchGroundingCooldownUntil
          ? Math.ceil((searchGroundingCooldownUntil - now) / 1000)
          : 0,
      fallbackCount: stats.searchQuotaFallbacks,
    },
    totals: {
      requests: stats.totalRequests,
      fallbackSwitches: stats.fallbackSwitches,
      errorsByKind: stats.errorCounts,
    },
    modelStatus,
  };
}
