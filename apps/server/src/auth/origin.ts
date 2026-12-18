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

/**
 * Rejects mutating requests whose Origin doesn't match the host the client addressed.
 * Requests without an Origin header (non-browser clients) are allowed.
 */
export const originCheck: MiddlewareHandler = async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next();
  const origin = c.req.header('origin');
  if (origin === undefined) return next();
  let parsed: URL | undefined;
  try {
    parsed = new URL(origin);
  } catch {
    parsed = undefined;
  }
  const expected = requestHost(c.req.header('x-forwarded-host'), c.req.header('host'), c.req.url);
  const ok =
    parsed !== undefined &&
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    parsed.host.toLowerCase() === normaliseHost(parsed.protocol, expected)?.toLowerCase();
  if (!ok) return c.json({ error: 'forbidden_origin' }, 403);
  return next();
};
