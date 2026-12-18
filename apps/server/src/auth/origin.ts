import type { MiddlewareHandler } from 'hono';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

function requestHost(forwardedHost: string | undefined, host: string | undefined, url: string) {
  const first = forwardedHost?.split(',')[0]?.trim();
  return first || host?.trim() || new URL(url).host;
}

/** Normalise `host` as it would appear in an origin using `protocol` (drops default ports). */
function normaliseHost(protocol: string, host: string): string | undefined {
  try {
    return new URL(`${protocol}//${host}`).host;
  } catch {
    return undefined;
  }
}

/** True if `origin` is an http(s) origin whose host equals `expectedHost` (default ports ignored). */
export function originMatchesHost(origin: string, expectedHost: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  return (
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    parsed.host.toLowerCase() === normaliseHost(parsed.protocol, expectedHost)?.toLowerCase()
  );
}

/** Host the client addressed: first X-Forwarded-Host entry, else Host. */
export function addressedHost(
  forwardedHost: string | undefined,
  host: string | undefined,
): string | undefined {
  return forwardedHost?.split(',')[0]?.trim() || host?.trim() || undefined;
}

/**
 * Rejects mutating requests whose Origin doesn't match the host the client addressed.
 * Requests without an Origin header (non-browser clients) are allowed.
 */
export const originCheck: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next();
  const origin = c.req.header('origin');
  if (origin === undefined) return next();
  const expected = requestHost(c.req.header('x-forwarded-host'), c.req.header('host'), c.req.url);
  if (!originMatchesHost(origin, expected)) return c.json({ error: 'forbidden_origin' }, 403);
  return next();
};
