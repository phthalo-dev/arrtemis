import { hash } from '@node-rs/argon2';
import type { Hono as HonoBase } from 'hono';
import { generateSignedCookie } from 'hono/cookie';
import { beforeAll, beforeEach, expect, test } from 'vitest';
import { createApp, type AppEnv } from '../app.js';
import type { Config } from '../config.js';
import { LoginRateLimiter, MAX_FAILURES, WINDOW_MS } from './rate-limit.js';
import { verifySessionCookie } from './session.js';

type Hono = HonoBase<AppEnv>;

const SECRET = 's'.repeat(32);
const DAY = 24 * 60 * 60 * 1000;
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hash('pw');
});

function config(basePath = '', trustProxy = true): Config {
  return {
    port: 3000,
    basePath,
    trustProxy,
    auth: { mode: 'password', username: 'admin', passwordHash, sessionSecret: SECRET },
    services: {},
  };
}

let clock: number;
const now = () => clock;
beforeEach(() => {
  clock = Date.UTC(2026, 11, 17);
});

// Adds a protected route under /api so requireSession behaviour can be observed.
function withProtected(app: Hono, base = ''): Hono {
  app.get(`${base}/api/protected`, (c) => c.json({ ok: true }));
  return app;
}
const appWith = (cfg: Config) => withProtected(createApp(cfg, { now }), cfg.basePath);
const appWithBase = (base: string) => appWith(config(base));

function login(
  app: Hono,
  username: string,
  password: string,
  headers: Record<string, string> = {},
  path = '/api/auth/login',
) {
  return app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ username, password }),
  });
}

const cookieOf = (r: Response) => r.headers.get('set-cookie')!.split(';')[0]!;

async function session(app: Hono, cookie?: string, path = '/api/session') {
  const r = await app.request(path, { headers: cookie ? { cookie } : {} });
  expect(r.status).toBe(200);
  return (await r.json()) as { authenticated: boolean; mode: string; username?: string };
}

let app: Hono;
beforeEach(() => {
  app = appWith(config());
});

test('login sets HttpOnly SameSite=Strict cookie, no Secure over http', async () => {
  const r = await login(app, 'admin', 'pw', { origin: 'http://localhost' });
  expect(r.status).toBe(204);
  const c = r.headers.get('set-cookie')!;
  expect(c).toMatch(/arrtemis_session=/);
  expect(c).toMatch(/HttpOnly/i);
  expect(c).toMatch(/SameSite=Strict/i);
  expect(c).not.toMatch(/Secure/i);
  expect(c).toMatch(/Path=\/(;|$)/);
  expect(c).toMatch(/Max-Age=2592000/);
});

test('cookie is Secure behind X-Forwarded-Proto https', async () => {
  const r = await login(app, 'admin', 'pw', { 'x-forwarded-proto': 'https' });
  expect(r.headers.get('set-cookie')).toMatch(/Secure/i);
});

test('wrong password → 401; 6th failure in window → 429', async () => {
  const ip = { 'x-forwarded-for': '10.0.0.1' };
  for (let i = 0; i < 5; i++) {
    const r = await login(app, 'admin', 'wrong', ip);
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: 'invalid_credentials' });
    expect(r.headers.get('set-cookie')).toBeNull();
  }
  const blocked = await login(app, 'admin', 'wrong', ip);
  expect(blocked.status).toBe(429);
  expect(await blocked.json()).toEqual({ error: 'too_many_attempts' });
  // Correct credentials are also refused while blocked.
  expect((await login(app, 'admin', 'pw', ip)).status).toBe(429);
  // Other IPs are unaffected.
  expect((await login(app, 'admin', 'pw', { 'x-forwarded-for': '10.0.0.2' })).status).toBe(204);
  // The window slides: after 15 minutes the IP may try again.
  clock += 15 * 60 * 1000 + 1;
  expect((await login(app, 'admin', 'pw', ip)).status).toBe(204);
});

test('wrong username → 401 (same response as wrong password)', async () => {
  const r = await login(app, 'root', 'pw');
  expect(r.status).toBe(401);
  expect(await r.json()).toEqual({ error: 'invalid_credentials' });
});

test('successful login clears that IP’s failures', async () => {
  const ip = { 'x-forwarded-for': '10.0.0.3' };
  for (let i = 0; i < 4; i++) expect((await login(app, 'admin', 'x', ip)).status).toBe(401);
  expect((await login(app, 'admin', 'pw', ip)).status).toBe(204);
  for (let i = 0; i < 5; i++) expect((await login(app, 'admin', 'x', ip)).status).toBe(401);
  expect((await login(app, 'admin', 'x', ip)).status).toBe(429);
});

test('malformed login body → 400', async () => {
  const bad = ['not json', '{}', '{"username":"admin"}', '{"username":1,"password":"pw"}', '[]'];
  for (const body of bad) {
    const r = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: 'bad_request' });
  }
});

test('session endpoint reflects login; tampered cookie is unauthenticated', async () => {
  expect(await session(app)).toEqual({ authenticated: false, mode: 'password' });
  const cookie = cookieOf(await login(app, 'admin', 'pw'));
  expect(await session(app, cookie)).toEqual({
    authenticated: true,
    mode: 'password',
    username: 'admin',
  });
  expect((await app.request('/api/protected', { headers: { cookie } })).status).toBe(200);

  // Flip one character of the signed payload.
  const [name, value] = cookie.split('=') as [string, string];
  const decoded = decodeURIComponent(value);
  const tampered = `${name}=${encodeURIComponent(decoded.replace('admin', 'admim'))}`;
  expect(await session(app, tampered)).toEqual({ authenticated: false, mode: 'password' });
  const r = await app.request('/api/protected', { headers: { cookie: tampered } });
  expect(r.status).toBe(401);
  expect(await r.json()).toEqual({ error: 'unauthenticated' });

  // A cookie signed with another secret is rejected too.
  const forged = (
    await generateSignedCookie(
      'arrtemis_session',
      JSON.stringify({ u: 'admin', exp: clock + DAY }),
      'x'.repeat(32),
    )
  ).split(';')[0]!;
  expect(await session(app, forged)).toEqual({ authenticated: false, mode: 'password' });
  expect(await session(app, 'arrtemis_session=garbage')).toEqual({
    authenticated: false,
    mode: 'password',
  });
});

test('protected API requires a session; auth and session endpoints do not', async () => {
  expect((await app.request('/api/protected')).status).toBe(401);
  expect((await app.request('/api/session')).status).toBe(200);
  expect((await login(app, 'admin', 'pw')).status).toBe(204);
});

test('logout clears the cookie and returns 204', async () => {
  const cookie = cookieOf(await login(app, 'admin', 'pw'));
  const r = await app.request('/api/auth/logout', { method: 'POST', headers: { cookie } });
  expect(r.status).toBe(204);
  const c = r.headers.get('set-cookie')!;
  expect(c).toMatch(/arrtemis_session=;/);
  expect(c).toMatch(/Max-Age=0/);
  expect(c).toMatch(/Path=\//);
});

test('cross-origin POST rejected with 403', async () => {
  const r = await app.request('/api/auth/logout', {
    method: 'POST',
    headers: { origin: 'http://evil.example', host: 'localhost' },
  });
  expect(r.status).toBe(403);
  expect(await r.json()).toEqual({ error: 'forbidden_origin' });
});

test('origin check: same-origin, X-Forwarded-Host, no Origin, null Origin, GET', async () => {
  const post = (headers: Record<string, string>, path = '/api/auth/logout') =>
    app.request(path, { method: 'POST', headers });
  expect((await post({ origin: 'http://localhost', host: 'localhost' })).status).toBe(204);
  expect((await post({ origin: 'http://localhost:8080', host: 'localhost:8080' })).status).toBe(
    204,
  );
  expect((await post({ origin: 'https://media.example', host: 'media.example:443' })).status).toBe(
    204,
  );
  expect((await post({ origin: 'http://localhost:8080', host: 'localhost:9090' })).status).toBe(
    403,
  );
  expect(
    (
      await post({
        origin: 'https://media.example',
        host: 'arrtemis:3000',
        'x-forwarded-host': 'media.example',
      })
    ).status,
  ).toBe(204);
  expect(
    (
      await post({
        origin: 'https://evil.example',
        host: 'evil.example',
        'x-forwarded-host': 'media.example',
      })
    ).status,
  ).toBe(403);
  expect((await post({})).status).toBe(204);
  expect((await post({ origin: 'null', host: 'localhost' })).status).toBe(403);
  // Applies app-wide, including unknown paths and the login route.
  expect((await post({ origin: 'http://evil.example', host: 'localhost' }, '/nope')).status).toBe(
    403,
  );
  expect((await login(app, 'admin', 'pw', { origin: 'http://evil.example' })).status).toBe(403);
  // Safe methods are not checked.
  const g = await app.request('/api/session', { headers: { origin: 'http://evil.example' } });
  expect(g.status).toBe(200);
});

test('AUTH=none: session authenticated, protected route open', async () => {
  const none = appWith({
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' },
    services: {},
  });
  expect(await session(none)).toEqual({ authenticated: true, mode: 'none' });
  expect((await none.request('/api/protected')).status).toBe(200);
  const r = await none.request('/api/auth/logout', { method: 'POST' });
  expect(r.status).toBe(204);
  expect(r.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  expect(verifySessionCookie(undefined, { ...config(), auth: { mode: 'none' } }, clock)).toBe(true);
});

test('under BASE_PATH=/arrtemis routes and cookie Path are prefixed', async () => {
  const based = appWithBase('/arrtemis');
  const r = await login(based, 'admin', 'pw', {}, '/arrtemis/api/auth/login');
  expect(r.status).toBe(204);
  expect(r.headers.get('set-cookie')).toMatch(/Path=\/arrtemis/);
  const cookie = cookieOf(r);
  expect((await session(based, cookie, '/arrtemis/api/session')).authenticated).toBe(true);
  expect((await based.request('/arrtemis/api/protected')).status).toBe(401);
  expect((await based.request('/arrtemis/api/protected', { headers: { cookie } })).status).toBe(
    200,
  );
  expect((await based.request('/api/session')).status).toBe(404);
  const out = await based.request('/arrtemis/api/auth/logout', { method: 'POST' });
  expect(out.headers.get('set-cookie')).toMatch(/Path=\/arrtemis/);
});

test('session expires after 30 days', async () => {
  const cookie = cookieOf(await login(app, 'admin', 'pw'));
  clock += 30 * DAY - 1;
  expect((await session(app, cookie)).authenticated).toBe(true);
  clock += 1;
  expect((await session(app, cookie)).authenticated).toBe(false);
  expect((await app.request('/api/protected', { headers: { cookie } })).status).toBe(401);
});

test('verifySessionCookie validates signature, username and expiry', async () => {
  const cfg = config();
  const header = `other=1; ${cookieOf(await login(app, 'admin', 'pw'))}`;
  expect(verifySessionCookie(header, cfg, clock)).toBe(true);
  expect(verifySessionCookie(header, cfg, clock + 30 * DAY)).toBe(false);
  expect(verifySessionCookie(undefined, cfg, clock)).toBe(false);
  expect(verifySessionCookie('arrtemis_session=x.y', cfg, clock)).toBe(false);
  // Changing the configured username invalidates existing sessions.
  const renamed: Config = { ...cfg, auth: { ...cfg.auth, username: 'other' } as Config['auth'] };
  expect(verifySessionCookie(header, renamed, clock)).toBe(false);
  // Rotating the secret invalidates existing sessions.
  const rotated: Config = {
    ...cfg,
    auth: { ...cfg.auth, sessionSecret: 'r'.repeat(32) } as Config['auth'],
  };
  expect(verifySessionCookie(header, rotated, clock)).toBe(false);
});

test('auth-path exemption cannot be abused to reach protected routes', async () => {
  for (const path of [
    '/api/auth/../protected',
    '/api/auth/%2e%2e/protected',
    '/api/session/../protected',
  ]) {
    const r = await app.request(path);
    expect(r.status === 401 || r.status === 404).toBe(true);
  }
});

test('rate limiter keeps bounded state', () => {
  const l = new LoginRateLimiter();
  for (let i = 0; i < 100; i++) l.recordFailure('a', 0);
  expect(l.isBlocked('a', 0)).toBe(true);
  expect(l.isBlocked('a', WINDOW_MS)).toBe(false);
  expect(l.size).toBe(0);
  for (let i = 0; i < 1500; i++) l.recordFailure(`ip${i}`, 0);
  l.recordFailure('late', WINDOW_MS);
  expect(l.size).toBeLessThan(1500);
  for (let i = 0; i < MAX_FAILURES - 1; i++) l.recordFailure('b', WINDOW_MS);
  expect(l.isBlocked('b', WINDOW_MS)).toBe(false);
  l.recordFailure('b', WINDOW_MS);
  expect(l.isBlocked('b', WINDOW_MS)).toBe(true);
  l.clear('b');
  expect(l.isBlocked('b', WINDOW_MS)).toBe(false);
});

test('parallel wrong logins from one IP cannot exceed the limit', async () => {
  const ip = { 'x-forwarded-for': '10.0.1.1' };
  const results = await Promise.all(
    Array.from({ length: 20 }, () => login(app, 'admin', 'wrong', ip)),
  );
  const statuses = results.map((r) => r.status);
  expect(statuses.filter((s) => s !== 429).length).toBeLessThanOrEqual(5);
  expect(statuses.filter((s) => s === 401).length).toBe(5);
  expect((await login(app, 'admin', 'pw', ip)).status).toBe(429);
});

test('TRUST_PROXY=true: rightmost X-Forwarded-For entry is the bucket; spoofed prefix ignored', async () => {
  for (let i = 0; i < 5; i++) {
    const spoof = { 'x-forwarded-for': `1.2.3.${i}, 10.0.2.1` };
    expect((await login(app, 'admin', 'wrong', spoof)).status).toBe(401);
  }
  expect((await login(app, 'admin', 'pw', { 'x-forwarded-for': '9.9.9.9, 10.0.2.1' })).status).toBe(
    429,
  );
  expect(
    (await login(app, 'admin', 'pw', { 'x-forwarded-for': '10.0.2.1, 10.0.2.2' })).status,
  ).toBe(204);
});

test('TRUST_PROXY=false: X-Forwarded-For is ignored (socket address used)', async () => {
  const direct = appWith(config('', false));
  for (let i = 0; i < 5; i++) {
    const rotating = { 'x-forwarded-for': `10.0.3.${i}` };
    expect((await login(direct, 'admin', 'wrong', rotating)).status).toBe(401);
  }
  expect((await login(direct, 'admin', 'pw', { 'x-forwarded-for': '10.0.3.99' })).status).toBe(429);
});

test('login body over 4 KB → 413 payload_too_large (content-length and chunked)', async () => {
  const big = JSON.stringify({ username: 'admin', password: 'x'.repeat(5000) });
  const r1 = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': String(big.length) },
    body: big,
  });
  expect(r1.status).toBe(413);
  expect(await r1.json()).toEqual({ error: 'payload_too_large' });

  // No content-length: the limit is enforced while the stream is read, before JSON parsing.
  const enc = new TextEncoder();
  const chunked = new ReadableStream<Uint8Array>({
    start(ctl) {
      for (let i = 0; i < 10; i++) ctl.enqueue(enc.encode('x'.repeat(1000)));
      ctl.close();
    },
  });
  const r2 = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: chunked,
    duplex: 'half',
  } as RequestInit);
  expect(r2.status).toBe(413);
  expect(await r2.json()).toEqual({ error: 'payload_too_large' });

  // A normal login still works.
  expect((await login(app, 'admin', 'pw')).status).toBe(204);
});
