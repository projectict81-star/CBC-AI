/**
 * Resolves API request paths against an optional configured backend URL
 * (VITE_API_BASE_URL) so static deployments such as GitHub Pages can connect
 * to a separately hosted Node/Express backend without hardcoding secrets or URLs.
 */
export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_API_BASE_URL || '').trim()
      : '';
  return raw.replace(/\/+$/, '');
}

export function resolveApiUrl(path: string): string {
  const base = getApiBaseUrl();
  if (!base) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

export function isLikelyStaticHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.endsWith('.github.io') && !getApiBaseUrl();
}

export const STATIC_HOST_405_MESSAGE =
  'GitHub Pages is a static host and cannot run live AI server requests. Use the full hosted server for custom AI generation, or continue with built-in practice mode directly in your browser.';

export function isStaticHost405(status: number): boolean {
  return status === 405;
}
