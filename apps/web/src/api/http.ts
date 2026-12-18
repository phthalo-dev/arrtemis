import { basePath, currentAppPath } from './basePath.js';

type Navigator = (appPath: string) => void;

/** Full page load to an app path. The router swaps in a client-side navigator at startup. */
const reload: Navigator = (appPath) => window.location.assign(basePath() + appPath);
let navigate: Navigator = reload;
let here: () => string = currentAppPath;

/**
 * Install the function `apiFetch` uses to send the user to the login page, and where it reads
 * the current app path from (the router's location; `window.location` by default). Undefined
 * resets both.
 */
export function setNavigator(fn: Navigator | undefined, currentPath?: () => string): void {
  navigate = fn ?? reload;
  here = (fn && currentPath) || currentAppPath;
}

export function loginPath(redirect: string): string {
  return `/login?redirect=${encodeURIComponent(redirect)}`;
}

const isLoginPath = (appPath: string) => /^\/login(?:[/?#]|$)/.test(appPath);

/**
 * `fetch` for the arrtemis API: prefixes the base path and, when the session has gone away
 * (401), sends the user to `/login?redirect=<where they were>`. A 401 from the login endpoint
 * is a wrong password, not an expired session, so it is left to the caller.
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(basePath() + path, { credentials: 'same-origin', ...init });
  if (res.status === 401 && !path.startsWith('/api/auth/login')) {
    const from = here();
    if (!isLoginPath(from)) navigate(loginPath(from));
  }
  return res;
}
