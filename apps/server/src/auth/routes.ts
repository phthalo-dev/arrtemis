import { createHash, timingSafeEqual } from 'node:crypto';
import { getConnInfo } from '@hono/node-server/conninfo';
import { verify } from '@node-rs/argon2';
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app.js';
import { LOGIN_BODY_LIMIT, limitBody } from '../limits.js';
import { LoginRateLimiter } from './rate-limit.js';
import { endSession, sessionUser, startSession } from './session.js';

const MAX_FIELD_LENGTH = 1024;

/**
 * Client IP for rate limiting. With `trustProxy`, the rightmost X-Forwarded-For entry (the one
 * appended by the reverse proxy; earlier entries are client-controlled). Otherwise the socket.
 */
export function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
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

  auth.post('/login', limitBody(LOGIN_BODY_LIMIT), async (c) => {
    const config = c.get('config');
    if (config.auth.mode !== 'password') return c.body(null, 204);
    const now = c.get('now');
    const ip = clientIp(c, config.trustProxy);
    const tooMany = () => {
      c.header('Retry-After', String(Math.ceil(limiter.retryAfterMs(ip, now()) / 1000)));
      return c.json({ error: 'too_many_attempts' }, 429);
    };
    if (limiter.isBlocked(ip, now())) return tooMany();
    const creds = await readCredentials(c);
    if (!creds) return c.json({ error: 'bad_request' }, 400);

    // Check-and-reserve synchronously after the last await before verify: concurrent requests
    // that all passed the pre-parse check can't all reach argon2. The reservation counts as a
    // failure and is cleared on success.
    if (!limiter.tryReserve(ip, now())) return tooMany();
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
