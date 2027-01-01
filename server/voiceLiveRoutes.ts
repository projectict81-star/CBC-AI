import crypto from 'crypto';
import type http from 'http';
import type { Express, NextFunction, Request, Response } from 'express';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import {
  FALLBACK_VOICE_PRESETS,
  VOICE_IDLE_TIMEOUT_SEC,
  VOICE_INPUT_SAMPLE_RATE,
  VOICE_LANGUAGES,
  VOICE_LIVE_MODEL,
  VOICE_MAX_SESSION_SEC,
  VOICE_OUTPUT_SAMPLE_RATE,
  VOICE_SUBJECTS,
  VOICE_WARNING_BEFORE_EXPIRY_SEC,
  buildVoiceSystemInstruction,
  type VoicePresetDef,
  type VoiceServerMessage,
} from '../src/shared/voiceTutorTypes.ts';
import { getAllowedOrigins } from './authVerify.ts';

// Dedicated module-scope Live API client using v1beta (required for BidiGenerateContent and /voices).
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VOICE_WS_PATH = '/api/voice/live';
const TICKET_TTL_MS = 60_000; // Single-use ticket valid for 60 seconds
const MAX_CONCURRENT_SESSIONS_PER_USER = 2;
const MAX_CONCURRENT_SESSIONS_GLOBAL = 25;
const MAX_DAILY_SESSIONS_PER_USER = 40;
const SESSION_MINT_COOLDOWN_MS = 3_000;
const MAX_WS_PAYLOAD_BYTES = 256 * 1024; // 256 KB per incoming client frame
const MAX_AUDIO_CHUNKS_PER_SEC = 40; // generous cap above ~4–16 chunks/sec at 16kHz
const VOICE_LIST_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const CreateVoiceSessionSchema = z.object({
  mode: z.enum(['student_tutor', 'teacher_assistant', 'general_learning', 'spoken_quiz']).default('student_tutor'),
  subject: z.string().min(2).max(60).default('Mathematics'),
  educationLevel: z.enum(['P1–P4', 'P5–P7', 'S1–S4', 'S5–S6', 'Teacher']).default('S1–S4'),
  language: z.enum(['en', 'sw', 'lg']).default('en'),
  voiceName: z
    .string()
    .min(2)
    .max(64)
    .regex(/^[a-zA-Z0-9_\-]+$/)
    .default('Zephyr'),
  paceHint: z.enum(['slower', 'normal', 'faster']).default('normal'),
});

interface EphemeralTicket {
  uid: string;
  systemInstruction: string;
  voiceName: string;
  languageStatus: 'primary' | 'experimental';
  expiresAt: number;
  createdAt: number;
}

interface UserUsageBucket {
  dayKey: string;
  sessionsToday: number;
  lastMintAt: number;
}

const ticketStore = new Map<string, EphemeralTicket>();
const userUsageBuckets = new Map<string, UserUsageBucket>();
const activeSessionsByUser = new Map<string, number>();
const activeLiveClosers = new Set<() => void>();
let globalActiveSessions = 0;

let cachedVoices: { list: VoicePresetDef[]; expiresAt: number } | null = null;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function cleanupExpiredTickets() {
  const now = Date.now();
  for (const [key, value] of ticketStore.entries()) {
    if (value.expiresAt <= now) {
      ticketStore.delete(key);
    }
  }
  if (ticketStore.size > 500) {
    // Safety cap: evict oldest entries
    const sorted = [...ticketStore.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
    for (let i = 0; i < sorted.length - 500; i++) {
      ticketStore.delete(sorted[i][0]);
    }
  }
  const day = todayKey();
  if (userUsageBuckets.size > 5000) {
    for (const [uid, bucket] of userUsageBuckets.entries()) {
      if (bucket.dayKey !== day) userUsageBuckets.delete(uid);
    }
  }
}

setInterval(cleanupExpiredTickets, 30_000).unref();

let onActiveSessionsChangeCallback: ((count: number) => void) | null = null;
let onVoiceSessionEventCallback:
  | ((event: { ok: boolean; errorKind?: string; errorMessage?: string; isVoiceSession?: boolean }) => void)
  | null = null;

function incrementActiveUser(uid: string) {
  globalActiveSessions += 1;
  activeSessionsByUser.set(uid, (activeSessionsByUser.get(uid) || 0) + 1);
  onActiveSessionsChangeCallback?.(globalActiveSessions);
}

function decrementActiveUser(uid: string) {
  globalActiveSessions = Math.max(0, globalActiveSessions - 1);
  const next = (activeSessionsByUser.get(uid) || 0) - 1;
  if (next <= 0) {
    activeSessionsByUser.delete(uid);
  } else {
    activeSessionsByUser.set(uid, next);
  }
  onActiveSessionsChangeCallback?.(globalActiveSessions);
}

function isOriginAllowedForWs(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) {
    // Non-browser clients without Origin are blocked by single-use ticket requirement
    return true;
  }
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const host = forwardedHost || req.headers.host || '';
  if (!host) return false;

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
      return false;
    }
    const normalizedOrigin = parsedOrigin.origin.toLowerCase();
    if (getAllowedOrigins().includes(normalizedOrigin)) {
      return true;
    }
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function sanitizeVoiceError(err: unknown): { message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('api_key') || lower.includes('api key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      message: 'Voice service authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
      code: 'CONFIG_ERROR',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      message: 'The Live Voice service is currently at capacity. Please wait a moment and try again.',
      code: 'RATE_LIMIT',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      message: 'The configured live voice model is temporarily unavailable.',
      code: 'MODEL_UNAVAILABLE',
    };
  }
  return {
    message: 'The live voice connection encountered an error. You can reconnect right away.',
    code: 'LIVE_ERROR',
  };
}

function sendJson(ws: WebSocket, payload: VoiceServerMessage) {
  if (ws.readyState === ws.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}

export function registerVoiceLiveRoutes(
  app: Express,
  deps: {
    requireSameOrigin: (req: Request, res: Response, next: NextFunction) => unknown;
    requireAuth: (req: Request, res: Response, next: NextFunction) => unknown;
    aiRateLimitMiddleware: (req: Request, res: Response, next: NextFunction) => unknown;
    isVoiceEnabled?: () => boolean;
    getDailyVoiceLimit?: () => number;
    getDisabledMessage?: () => string;
    onActiveSessionsChange?: (count: number) => void;
    onVoiceSessionEvent?: (event: {
      ok: boolean;
      errorKind?: string;
      errorMessage?: string;
      isVoiceSession?: boolean;
    }) => void;
  }
) {
  onActiveSessionsChangeCallback = deps.onActiveSessionsChange || null;
  onVoiceSessionEventCallback = deps.onVoiceSessionEvent || null;

  // Public non-sensitive capability probe (lets static hosts detect live backend availability)
  app.get('/api/voice/status', (_req: Request, res: Response) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
    const enabled = deps.isVoiceEnabled ? deps.isVoiceEnabled() : true;
    return res.json({
      available: hasKey && enabled,
      model: VOICE_LIVE_MODEL,
      wsPath: VOICE_WS_PATH,
      maxDurationSec: VOICE_MAX_SESSION_SEC,
      inputSampleRate: VOICE_INPUT_SAMPLE_RATE,
      outputSampleRate: VOICE_OUTPUT_SAMPLE_RATE,
      ...(!hasKey
        ? { reason: 'Voice AI Tutor backend is waiting for GEMINI_API_KEY in Settings > Secrets.' }
        : !enabled
          ? {
              reason:
                deps.getDisabledMessage?.() ||
                'Voice AI Tutor is temporarily disabled by an administrator.',
            }
          : {}),
    });
  });

  // Authenticated voice preset list backed by liveAi.voices.list with safe fallback
  app.get(
    '/api/voice/voices',
    deps.requireSameOrigin,
    deps.requireAuth,
    async (_req: Request, res: Response) => {
      const now = Date.now();
      if (cachedVoices && cachedVoices.expiresAt > now) {
        return res.json({ voices: cachedVoices.list, source: 'cached' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.json({ voices: FALLBACK_VOICE_PRESETS, source: 'presets' });
      }
      try {
        const result = await liveAi.voices.list({
          type: ['prebuilt'],
          page_size: 40,
        });
        const mapped: VoicePresetDef[] = (result.voices || [])
          .flatMap((v): VoicePresetDef[] => {
            const id = typeof v?.id === 'string' ? v.id.trim() : '';
            if (!id) return [];
            return [
              {
                id,
                displayName: v.display_name || id,
                description: v.description || 'Natural Gemini Live voice',
                gender: v.gender,
                languageCode: v.language_code,
              },
            ];
          })
          .slice(0, 24);
        const finalVoices = mapped.length > 0 ? mapped : FALLBACK_VOICE_PRESETS;
        cachedVoices = { list: finalVoices, expiresAt: now + VOICE_LIST_CACHE_TTL_MS };
        return res.json({ voices: finalVoices, source: mapped.length > 0 ? 'live_api' : 'presets' });
      } catch {
        return res.json({ voices: FALLBACK_VOICE_PRESETS, source: 'presets' });
      }
    }
  );

  // Authenticated ephemeral ticket minting endpoint for Gemini Live WebSocket sessions
  app.post(
    '/api/voice/session',
    deps.requireSameOrigin,
    deps.requireAuth,
    deps.aiRateLimitMiddleware,
    (req: Request, res: Response) => {
      if (deps.isVoiceEnabled && !deps.isVoiceEnabled()) {
        return res.status(503).json({
          error:
            deps.getDisabledMessage?.() ||
            'Voice AI Tutor is temporarily disabled by an administrator.',
          errorKind: 'FEATURE_DISABLED',
          retryable: false,
        });
      }
      if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
        return res.status(503).json({
          error: 'Voice AI Tutor is not configured yet. Please check Settings > Secrets.',
          errorKind: 'CONFIG_ERROR',
          retryable: false,
        });
      }

      const uid = req.authUser?.uid;
      if (!uid) {
        return res.status(401).json({
          error: 'Please sign in with Google to start a Voice AI Tutor session.',
          errorKind: 'AUTH_REQUIRED',
          retryable: false,
        });
      }

      const parsed = CreateVoiceSessionSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({
          error: 'Invalid voice session settings. Please refresh and try again.',
          retryable: false,
        });
      }

      cleanupExpiredTickets();
      const now = Date.now();
      const day = todayKey();
      const existingBucket = userUsageBuckets.get(uid);
      const bucket: UserUsageBucket =
        existingBucket && existingBucket.dayKey === day
          ? existingBucket
          : { dayKey: day, sessionsToday: 0, lastMintAt: 0 };

      if (bucket.lastMintAt > 0 && now - bucket.lastMintAt < SESSION_MINT_COOLDOWN_MS) {
        const waitSec = Math.ceil((SESSION_MINT_COOLDOWN_MS - (now - bucket.lastMintAt)) / 1000);
        res.setHeader('Retry-After', String(waitSec));
        return res.status(429).json({
          error: `Please wait ${waitSec} second(s) before starting another voice conversation.`,
          errorKind: 'RATE_LIMIT',
          retryable: true,
        });
      }

      const dailyLimit = deps.getDailyVoiceLimit
        ? deps.getDailyVoiceLimit()
        : MAX_DAILY_SESSIONS_PER_USER;
      if (bucket.sessionsToday >= dailyLimit) {
        return res.status(429).json({
          error: `You have reached today's limit of ${dailyLimit} voice tutor sessions. Please try again tomorrow.`,
          errorKind: 'DAILY_LIMIT',
          retryable: false,
        });
      }

      if ((activeSessionsByUser.get(uid) || 0) >= MAX_CONCURRENT_SESSIONS_PER_USER) {
        return res.status(429).json({
          error: 'You already have active voice sessions open. Please end one before starting another.',
          errorKind: 'CONCURRENCY_LIMIT',
          retryable: true,
        });
      }

      if (globalActiveSessions >= MAX_CONCURRENT_SESSIONS_GLOBAL) {
        return res.status(503).json({
          error: 'Voice AI Tutor is busy right now. Please try again in a minute.',
          errorKind: 'SERVER_BUSY',
          retryable: true,
        });
      }

      const data = parsed.data;
      const safeSubject = VOICE_SUBJECTS.includes(data.subject as (typeof VOICE_SUBJECTS)[number])
        ? data.subject
        : data.subject.trim().slice(0, 60) || 'General Studies';
      const langDef = VOICE_LANGUAGES.find((l) => l.code === data.language) ?? VOICE_LANGUAGES[0];

      const systemInstruction = buildVoiceSystemInstruction({
        mode: data.mode,
        subject: safeSubject,
        educationLevel: data.educationLevel,
        language: data.language,
        paceHint: data.paceHint,
      });

      const ticket = crypto.randomBytes(32).toString('base64url');
      const expiresAt = now + TICKET_TTL_MS;

      ticketStore.set(ticket, {
        uid,
        systemInstruction,
        voiceName: data.voiceName,
        languageStatus: langDef.supportStatus,
        expiresAt,
        createdAt: now,
      });

      bucket.sessionsToday += 1;
      bucket.lastMintAt = now;
      userUsageBuckets.set(uid, bucket);
      onVoiceSessionEventCallback?.({ ok: true, isVoiceSession: true });

      return res.json({
        ticket,
        expiresAt,
        wsPath: VOICE_WS_PATH,
        maxDurationSec: VOICE_MAX_SESSION_SEC,
        warningBeforeExpirySec: VOICE_WARNING_BEFORE_EXPIRY_SEC,
        model: VOICE_LIVE_MODEL,
        inputSampleRate: VOICE_INPUT_SAMPLE_RATE,
        outputSampleRate: VOICE_OUTPUT_SAMPLE_RATE,
        voiceName: data.voiceName,
        languageStatus: langDef.supportStatus,
      });
    }
  );
}

export function attachVoiceLiveWebSocket(server: http.Server): () => void {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  const handleUpgrade = (req: http.IncomingMessage, socket: any, head: Buffer) => {
    let url: URL;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch {
      return;
    }
    if (url.pathname !== VOICE_WS_PATH) {
      return;
    }

    if (!isOriginAllowedForWs(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const ticketId = (url.searchParams.get('ticket') || '').trim();
    const ticket = ticketId ? ticketStore.get(ticketId) : undefined;
    // Consume ticket atomically (single-use)
    if (ticketId) ticketStore.delete(ticketId);

    if (!ticket || ticket.expiresAt <= Date.now()) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    if (
      globalActiveSessions >= MAX_CONCURRENT_SESSIONS_GLOBAL ||
      (activeSessionsByUser.get(ticket.uid) || 0) >= MAX_CONCURRENT_SESSIONS_PER_USER
    ) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      void bridgeLiveSession(ws, ticket);
    });
  };

  server.on('upgrade', handleUpgrade);

  const shutdownAll = () => {
    server.off('upgrade', handleUpgrade);
    for (const closeFn of [...activeLiveClosers]) {
      closeFn();
    }
    try {
      wss.close();
    } catch {
      // Ignore close errors
    }
  };

  return shutdownAll;
}

async function bridgeLiveSession(clientWs: WebSocket, ticket: EphemeralTicket) {
  const sessionId = `vs_${crypto.randomBytes(8).toString('hex')}`;
  const startedAt = Date.now();
  const sessionExpiresAt = startedAt + VOICE_MAX_SESSION_SEC * 1000;

  let cleanedUp = false;
  let lastActivityAt = startedAt;
  let audioChunksThisSecond = 0;
  let currentSecondBucket = Math.floor(startedAt / 1000);
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let warningTimer: ReturnType<typeof setTimeout> | null = null;
  let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;
  let idleInterval: ReturnType<typeof setInterval> | null = null;

  incrementActiveUser(ticket.uid);

  const cleanup = (reason: string, notifyClient = true) => {
    if (cleanedUp) return;
    cleanedUp = true;
    activeLiveClosers.delete(forceShutdown);

    if (warningTimer) clearTimeout(warningTimer);
    if (maxDurationTimer) clearTimeout(maxDurationTimer);
    if (idleInterval) clearInterval(idleInterval);

    if (notifyClient) {
      sendJson(clientWs, { type: 'closed', reason });
    }

    try {
      liveSession?.close();
    } catch {
      // Ignore Gemini session close errors
    }
    liveSession = null;

    if (clientWs.readyState === clientWs.OPEN || clientWs.readyState === clientWs.CONNECTING) {
      try {
        clientWs.close(1000, reason.slice(0, 100));
      } catch {
        // Ignore socket close errors
      }
    }

    decrementActiveUser(ticket.uid);
  };

  const forceShutdown = () => cleanup('server_shutdown', true);
  activeLiveClosers.add(forceShutdown);

  warningTimer = setTimeout(() => {
    sendJson(clientWs, { type: 'expiring', secondsLeft: VOICE_WARNING_BEFORE_EXPIRY_SEC });
  }, Math.max(1000, (VOICE_MAX_SESSION_SEC - VOICE_WARNING_BEFORE_EXPIRY_SEC) * 1000));

  maxDurationTimer = setTimeout(() => {
    cleanup('session_expired', true);
  }, VOICE_MAX_SESSION_SEC * 1000);

  idleInterval = setInterval(() => {
    if (Date.now() - lastActivityAt > VOICE_IDLE_TIMEOUT_SEC * 1000) {
      cleanup('idle_timeout', true);
    }
  }, 15_000);

  clientWs.on('close', () => cleanup('client_closed', false));
  clientWs.on('error', () => cleanup('client_error', false));

  let sessionPromise: Promise<Awaited<ReturnType<typeof liveAi.live.connect>>>;

  try {
    sessionPromise = liveAi.live.connect({
      model: VOICE_LIVE_MODEL,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: ticket.voiceName,
            },
          },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: ticket.systemInstruction,
      },
      callbacks: {
        onopen: () => {
          sendJson(clientWs, {
            type: 'ready',
            sessionId,
            expiresAt: sessionExpiresAt,
            maxDurationSec: VOICE_MAX_SESSION_SEC,
            model: VOICE_LIVE_MODEL,
            voiceName: ticket.voiceName,
          });
        },
        onmessage: (message: LiveServerMessage) => {
          if (cleanedUp) return;
          lastActivityAt = Date.now();
          const content = message.serverContent;
          if (!content) return;

          if (content.interrupted) {
            sendJson(clientWs, { type: 'interrupted' });
          }

          if (content.inputTranscription?.text) {
            sendJson(clientWs, {
              type: 'inputTranscript',
              text: content.inputTranscription.text,
            });
          }

          if (content.outputTranscription?.text) {
            sendJson(clientWs, {
              type: 'outputTranscript',
              text: content.outputTranscription.text,
            });
          }

          for (const part of content.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendJson(clientWs, {
                type: 'audio',
                data: part.inlineData.data,
              });
            }
          }

          if (content.turnComplete) {
            sendJson(clientWs, { type: 'turnComplete' });
          }
        },
        onerror: (err: unknown) => {
          if (cleanedUp) return;
          const info = sanitizeVoiceError(err);
          sendJson(clientWs, {
            type: 'error',
            message: info.message,
            code: info.code,
            fatal: true,
          });
          cleanup('gemini_error', false);
        },
        onclose: () => {
          if (!cleanedUp) {
            cleanup('gemini_closed', true);
          }
        },
      },
    });

    liveSession = await sessionPromise;
  } catch (err) {
    const info = sanitizeVoiceError(err);
    onVoiceSessionEventCallback?.({
      ok: false,
      errorKind: info.code,
      errorMessage: info.message,
      isVoiceSession: false,
    });
    sendJson(clientWs, {
      type: 'error',
      message: info.message,
      code: info.code,
      fatal: true,
    });
    cleanup('connect_failed', false);
    return;
  }

  clientWs.on('message', (raw) => {
    if (cleanedUp) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const msg = parsed as { type?: string; data?: unknown; text?: unknown };

    if (msg.type === 'ping') {
      sendJson(clientWs, { type: 'pong' });
      return;
    }

    if (msg.type === 'end') {
      cleanup('user_ended', true);
      return;
    }

    if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length <= 180_000) {
      const secBucket = Math.floor(Date.now() / 1000);
      if (secBucket !== currentSecondBucket) {
        currentSecondBucket = secBucket;
        audioChunksThisSecond = 0;
      }
      audioChunksThisSecond += 1;
      if (audioChunksThisSecond > MAX_AUDIO_CHUNKS_PER_SEC) {
        return;
      }
      lastActivityAt = Date.now();
      sessionPromise
        .then((session) => {
          if (cleanedUp) return;
          session.sendRealtimeInput({
            audio: {
              data: msg.data as string,
              mimeType: `audio/pcm;rate=${VOICE_INPUT_SAMPLE_RATE}`,
            },
          });
        })
        .catch(() => {
          // Handled by session error/close callbacks
        });
      return;
    }

    if (msg.type === 'text' && typeof msg.text === 'string') {
      const cleanText = msg.text.trim().slice(0, 1000);
      if (!cleanText) return;
      lastActivityAt = Date.now();
      sessionPromise
        .then((session) => {
          if (cleanedUp) return;
          session.sendRealtimeInput({
            text: cleanText,
          });
        })
        .catch(() => {
          // Handled by session error/close callbacks
        });
    }
  });
}
