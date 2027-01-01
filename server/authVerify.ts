import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedAuthUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: VerifiedAuthUser;
    }
  }
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { map: Record<string, string>; expiresAt: number } | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string | null {
  if (cachedProjectId !== null) return cachedProjectId;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    const id = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
    if (!id || id === 'remixed-project-id') return null;
    cachedProjectId = id;
    return id;
  } catch {
    return null;
  }
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function fetchGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.map;
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 8000);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, { signal: ac.signal });
    if (!res.ok) {
      throw new Error(`Certificate fetch failed (${res.status})`);
    }
    const map = (await res.json()) as Record<string, string>;
    const cc = res.headers.get('cache-control') || '';
    const match = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = match ? Math.max(60, Math.min(3600 * 6, Number(match[1]))) : 300;
    cachedCerts = { map, expiresAt: now + maxAgeSec * 1000 };
    return map;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verifies a Firebase Auth ID token using Google's official public x509 certificates
 * and Node's built-in crypto RS256 signature verification (requires no IAM permissions).
 */
export async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project configuration is unavailable.');
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Malformed token.');
  }

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8'));
  } catch {
    throw new Error('Invalid token encoding.');
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const certs = await fetchGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const signature = base64UrlDecode(parts[2]);
  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const issExpected = `https://securetoken.google.com/${projectId}`;
  const exp = Number(payload.exp);
  const iat = Number(payload.iat);
  const authTime = Number(payload.auth_time);
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';

  if (payload.aud !== projectId) throw new Error('Token audience mismatch.');
  if (payload.iss !== issExpected) throw new Error('Token issuer mismatch.');
  if (!Number.isFinite(exp) || exp <= nowSec) throw new Error('Token expired.');
  if (!Number.isFinite(iat) || iat > nowSec + 300) throw new Error('Token issued in the future.');
  if (!Number.isFinite(authTime) || authTime > nowSec + 300) throw new Error('Invalid auth time.');
  if (!sub || sub.length > 128) throw new Error('Invalid token subject.');

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
  };
}

/**
 * Express middleware requiring a verified Firebase ID token via Authorization: Bearer <token>.
 */
export async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Please sign in with Google to use AI features and save your progress.',
      errorKind: 'AUTH_REQUIRED',
      retryable: false,
    });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    return res.status(401).json({
      error: 'Your sign-in session is invalid. Please sign in again.',
      errorKind: 'AUTH_REQUIRED',
      retryable: false,
    });
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    return next();
  } catch {
    return res.status(401).json({
      error: 'Your sign-in session expired. Please sign in again with Google.',
      errorKind: 'AUTH_REQUIRED',
      retryable: false,
    });
  }
}

export function getAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS || '';
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
}

/**
 * Rejects cross-origin browser requests when an Origin header is supplied and does not match the app host
 * or an explicitly configured origin in ALLOWED_ORIGINS.
 */
export function requireSameOriginIfPresent(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!origin) return next();

  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const host = forwardedHost || req.headers.host || '';
  if (!host) return next();

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.protocol !== 'https:' && parsedOrigin.protocol !== 'http:') {
      return res.status(403).json({ error: 'Request origin is not permitted.', retryable: false });
    }
    const normalizedOrigin = parsedOrigin.origin.toLowerCase();
    if (getAllowedOrigins().includes(normalizedOrigin)) {
      return next();
    }
    if (parsedOrigin.host.toLowerCase() !== host.toLowerCase()) {
      return res.status(403).json({ error: 'Cross-origin request blocked.', retryable: false });
    }
    return next();
  } catch {
    return res.status(403).json({ error: 'Invalid request origin.', retryable: false });
  }
}

/**
 * Server-side allowlist check ensuring external URLs only use http:// or https://.
 */
export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
