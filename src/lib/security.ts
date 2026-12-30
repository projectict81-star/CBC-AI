/**
 * Client-side security utilities: safe external URL validation, friendly auth error messages,
 * and cryptographically random ID generation.
 */

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow pop-ups for this site and tap Sign in again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in was cancelled before finishing. Tap "Sign in with Google" whenever you are ready.';
    case 'auth/cancelled-popup-request':
      return 'A sign-in window is already open. Please finish or close it, then try again.';
    case 'auth/unauthorized-domain':
      return 'This web address is not yet authorized for Google sign-in. Ask the administrator to add it under Firebase Authentication > Settings > Authorized domains.';
    case 'auth/network-request-failed':
      return 'Network connection interrupted during sign-in. Please check your internet connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not currently enabled in Firebase Authentication settings.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your school administrator.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts in a short time. Please wait a minute and try again.';
    default: {
      if (err instanceof Error && err.message && !err.message.includes('{')) {
        return 'Could not complete sign-in right now. Please try again.';
      }
      return 'Could not complete sign-in right now. Please try again.';
    }
  }
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${cleanPrefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${cleanPrefix}_${Date.now()}_${hex}`;
  }
  return `${cleanPrefix}_${Date.now()}`;
}
