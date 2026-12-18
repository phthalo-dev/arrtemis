import { basePath, currentAppPath } from './basePath.js';

type Navigator = (appPath: string) => void;
type UpstreamUnauthorizedHandler = (service: string) => void;

/** Full page load to an app path. The router swaps in a client-side navigator at startup. */
const reload: Navigator = (appPath) => window.location.assign(basePath() + appPath);
let navigate: Navigator = reload;
let here: () => string = currentAppPath;
let onUpstreamUnauthorized: UpstreamUnauthorizedHandler | undefined;

/**
 * Install the function `apiFetch` uses to send the user to the login page, and where it reads
 * the current app path from (the router's location; `window.location` by default). Undefined
 * resets both.
 */
export function setNavigator(fn: Navigator | undefined, currentPath?: () => string): void {
  navigate = fn ?? reload;
  here = (fn && currentPath) || currentAppPath;
}

/**
 * Install what happens when a proxied service rejects arrtemis' credentials (502
 * `upstream_unauthorized`): the app refetches `['services']` so the service gate shows.
 */
export function setUpstreamUnauthorizedHandler(fn: UpstreamUnauthorizedHandler | undefined): void {
  onUpstreamUnauthorized = fn;
}

export function loginPath(redirect: string): string {
  return `/login?redirect=${encodeURIComponent(redirect)}`;
}

const isLoginPath = (appPath: string) => /^\/login(?:[/?#]|$)/.test(appPath);

async function errorBody(res: Response): Promise<{ error?: unknown; service?: unknown }> {
  try {
    const body: unknown = await res.clone().json();
    return typeof body === 'object' && body !== null ? body : {};
  } catch {
    return {};
  }
}

/**
 * The response handling every arrtemis API call shares:
 * - arrtemis' own 401 (`{error:'unauthenticated'}`) means the session has gone away, so the
 *   user is sent to `/login?redirect=<where they were>`. Any other 401 is left to the caller.
 * - 502 `upstream_unauthorized` (or `upstream_auth_failed`, qBittorrent's login) means a service
 *   rejected arrtemis' API key or password; the session is fine, so this never navigates.
 */
async function handle(res: Response, isLoginCall: boolean): Promise<Response> {
  if (res.status === 401 && !isLoginCall) {
    if ((await errorBody(res)).error === 'unauthenticated') {
      const from = here();
      if (!isLoginPath(from)) navigate(loginPath(from));
    }
  } else if (res.status === 502) {
    const body = await errorBody(res);
    if (body.error === 'upstream_unauthorized' && typeof body.service === 'string') {
      onUpstreamUnauthorized?.(body.service);
    } else if (body.error === 'upstream_auth_failed') {
      // The qBittorrent proxy's own login was rejected.
      onUpstreamUnauthorized?.('qbittorrent');
    }
  }
  return res;
}

/**
 * `fetch` with the shared arrtemis response handling, for the generated API clients (which pass
 * full URLs). See `clients.ts`.
 */
export const handledFetch: typeof fetch = async (input, init) =>
  handle(await fetch(input, init), false);

/**
 * `fetch` for the arrtemis API: prefixes the base path and applies the shared response
 * handling. A 401 from the login endpoint is a wrong password, not an expired session, so it is
 * left to the caller.
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(basePath() + path, { credentials: 'same-origin', ...init });
  return handle(res, path.startsWith('/api/auth/login'));
}
