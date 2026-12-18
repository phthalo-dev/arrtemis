import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, setSignedCookie } from 'hono/cookie';
import { parse } from 'hono/utils/cookie';
import type { Config } from '../config.js';
import type { AppEnv } from '../app.js';

export const SESSION_COOKIE = 'arrtemis_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

interface SessionPayload {
  u: string;
  exp: number;
}

export const cookiePath = (config: Config) => config.basePath || '/';

/**
 * Synchronous verifier for cookies written by Hono's `setSignedCookie`
 * (`value.base64(HMAC-SHA256(secret, 0xFF || "name=value"))`).
 */
function verifySigned(name: string, raw: string, secret: string): string | undefined {
  const dot = raw.lastIndexOf('.');
  if (dot < 0) return undefined;
  const value = raw.slice(0, dot);
  const signature = Buffer.from(raw.slice(dot + 1), 'base64');
  const expected = createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from([0xff]), Buffer.from(`${name}=${value}`)]))
    .digest();
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) {
    return undefined;
  }
  return value;
}

function readPayload(value: string): SessionPayload | undefined {
  try {
    const p: unknown = JSON.parse(value);
    if (
      typeof p === 'object' &&
      p !== null &&
      typeof (p as SessionPayload).u === 'string' &&
      typeof (p as SessionPayload).exp === 'number'
    ) {
      return p as SessionPayload;
    }
  } catch {
    // fall through
  }
  return undefined;
}

/** Returns the session's username if the Cookie header carries a valid, unexpired session. */
export function sessionUser(
  cookieHeader: string | undefined,
  config: Config,
  now: number,
): string | undefined {
  if (config.auth.mode !== 'password' || !cookieHeader) return undefined;
  const raw = parse(cookieHeader, SESSION_COOKIE)[SESSION_COOKIE];
  if (raw === undefined) return undefined;
  const value = verifySigned(SESSION_COOKIE, raw, config.auth.sessionSecret);
  const payload = value === undefined ? undefined : readPayload(value);
  if (!payload || payload.u !== config.auth.username || !(now < payload.exp)) return undefined;
  return payload.u;
}

/** True if the request may proceed: auth is disabled, or the cookie is a valid session. */
export function verifySessionCookie(
  cookieHeader: string | undefined,
  config: Config,
  now: number,
): boolean {
  if (config.auth.mode === 'none') return true;
  return sessionUser(cookieHeader, config, now) !== undefined;
}

function isHttps(c: Context): boolean {
  const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  return proto ? proto === 'https' : new URL(c.req.url).protocol === 'https:';
}

export async function startSession(c: Context<AppEnv>, username: string): Promise<void> {
  const config = c.get('config');
  if (config.auth.mode !== 'password') return;
  const payload: SessionPayload = { u: username, exp: c.get('now')() + SESSION_TTL_SECONDS * 1000 };
  await setSignedCookie(c, SESSION_COOKIE, JSON.stringify(payload), config.auth.sessionSecret, {
    path: cookiePath(config),
    maxAge: SESSION_TTL_SECONDS,
    httpOnly: true,
    sameSite: 'Strict',
    secure: isHttps(c),
  });
}

export function endSession(c: Context<AppEnv>): void {
  const config = c.get('config');
  deleteCookie(c, SESSION_COOKIE, {
    path: cookiePath(config),
    httpOnly: true,
    sameSite: 'Strict',
    secure: isHttps(c),
  });
}

/** Rejects requests without a valid session with 401. Passes everything in `none` mode. */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!verifySessionCookie(c.req.header('cookie'), c.get('config'), c.get('now')())) {
    return c.json({ error: 'unauthenticated' }, 401);
  }
  return next();
};
