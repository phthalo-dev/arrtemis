import { createHash, timingSafeEqual } from 'node:crypto';
import { getConnInfo } from '@hono/node-server/conninfo';
import { verify } from '@node-rs/argon2';
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app.js';
import { LoginRateLimiter } from './rate-limit.js';
import { endSession, sessionUser, startSession } from './session.js';

const MAX_FIELD_LENGTH = 1024;

export function clientIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    return 'unknown'; // no Node socket (e.g. app.request() in tests)
  }
}

const digest = (s: string) => createHash('sha256').update(s).digest();
const safeEqual = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

async function readCredentials(c: Context) {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return undefined;
  }
  if (typeof body !== 'object' || body === null) return undefined;
  const { username, password } = body as Record<string, unknown>;
  if (typeof username !== 'string' || typeof password !== 'string') return undefined;
  if (username.length > MAX_FIELD_LENGTH || password.length > MAX_FIELD_LENGTH) return undefined;
  return { username, password };
}

/** Routes mounted at `/api/auth`. */
export function authRoutes(): Hono<AppEnv> {
  const limiter = new LoginRateLimiter();
  const auth = new Hono<AppEnv>();

  auth.post('/login', async (c) => {
    const config = c.get('config');
    if (config.auth.mode !== 'password') return c.body(null, 204);
    const now = c.get('now');
    const ip = clientIp(c);
    if (limiter.isBlocked(ip, now())) {
      c.header('Retry-After', String(Math.ceil(limiter.retryAfterMs(ip, now()) / 1000)));
      return c.json({ error: 'too_many_attempts' }, 429);
    }
    const creds = await readCredentials(c);
    if (!creds) return c.json({ error: 'bad_request' }, 400);

    // Count the attempt before the (slow) verify so concurrent guesses can't overshoot the limit.
    limiter.recordFailure(ip, now());
    const userOk = safeEqual(creds.username, config.auth.username);
    // Always run argon2 so a wrong username costs the same as a wrong password.
    const passOk = await verify(config.auth.passwordHash, creds.password).catch(() => false);
    if (!userOk || !passOk) return c.json({ error: 'invalid_credentials' }, 401);

    limiter.clear(ip);
    await startSession(c, config.auth.username);
    return c.body(null, 204);
  });

  auth.post('/logout', (c) => {
    endSession(c);
    return c.body(null, 204);
  });

  return auth;
}

/** `GET /api/session`: always 200. */
export function sessionHandler(c: Context<AppEnv>) {
  const config = c.get('config');
  if (config.auth.mode === 'none') return c.json({ authenticated: true, mode: 'none' as const });
  const username = sessionUser(c.req.header('cookie'), config, c.get('now')());
  return c.json(
    username === undefined
      ? { authenticated: false, mode: 'password' as const }
      : { authenticated: true, mode: 'password' as const, username },
  );
}
