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

export const STATIC_HOST_405_MESSAGE =
  'This live AI feature needs the full Uganda CBC AI backend server, which cannot run on static GitHub Pages (HTTP 405). Open the full app server for custom live AI responses, or use the built-in interactive lesson guides below.';

export function isStaticHost405(status: number): boolean {
  return status === 405;
}
