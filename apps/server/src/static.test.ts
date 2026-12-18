import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { createApp } from './app.js';
import type { Config } from './config.js';
import { injectBase } from './static.js';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'arrtemis-web-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><head><title>x</title></head><body>SHELL</body></html>',
  );
  writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log(1)');
  writeFileSync(join(dir, 'favicon.svg'), '<svg/>');
  // A secret next to (not inside) the static dir, for traversal tests.
  writeFileSync(join(dir, '..', 'arrtemis-secret.txt'), 'SECRET');
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(join(tmpdir(), 'arrtemis-secret.txt'), { force: true });
});

const app = (basePath: string, auth: Config['auth'] = { mode: 'none' }) =>
  createApp({ port: 3000, basePath, trustProxy: false, auth, services: {}, webDist: dir });
const html = { headers: { accept: 'text/html' } };

test('injectBase escapes the value', () => {
  expect(injectBase('<head></head>', '/a"b')).toContain('<base href="/a&quot;b/" />');
});

describe.each([
  ['', '/'],
  ['/arrtemis', '/arrtemis/'],
])('base %j', (base, href) => {
  const p = (s: string) => base + s;

  test('index injects <base href> and is no-cache', async () => {
    const res = await app(base).request(p('/'), html);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('same-origin');
    const body = await res.text();
    expect(body).toContain(`<base href="${href}" />`);
    expect(body.indexOf('<base')).toBeLessThan(body.indexOf('<title>'));
  });

  test('deep links and unknown HTML paths fall back to index', async () => {
    const res = await app(base).request(p('/radarr/movies'), html);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(`<base href="${href}" />`);
    expect((await app(base).request(p('/radarr/movies'))).status).toBe(200);
  });

  test('HEAD works', async () => {
    expect((await app(base).request(p('/radarr/movies'), { method: 'HEAD', ...html })).status).toBe(
      200,
    );
  });

  test('hashed assets are immutable, other files cached briefly', async () => {
    const a = await app(base).request(p('/assets/app-abc123.js'));
    expect(a.status).toBe(200);
    expect(a.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(a.headers.get('content-type')).toContain('javascript');
    expect(await a.text()).toBe('console.log(1)');
    const f = await app(base).request(p('/favicon.svg'));
    expect(f.status).toBe(200);
    expect(f.headers.get('cache-control')).not.toContain('immutable');
  });

  test('missing assets and non-HTML requests 404 instead of index', async () => {
    expect((await app(base).request(p('/assets/missing.js'), html)).status).toBe(404);
    expect((await app(base).request(p('/nope.png'))).status).toBe(404);
    expect(
      (await app(base).request(p('/radarr/movies'), { headers: { accept: 'application/json' } }))
        .status,
    ).toBe(404);
  });

  test('unknown /api and /signalr paths are JSON 404', async () => {
    for (const path of ['/api/nope', '/api', '/signalr/nope']) {
      const res = await app(base).request(p(path), html);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
  });

  test.each([
    '/..%2farrtemis-secret.txt',
    '/%2e%2e/arrtemis-secret.txt',
    '/assets/..%2f..%2farrtemis-secret.txt',
    '/..%5carrtemis-secret.txt',
    '/assets/..%5c..%5carrtemis-secret.txt',
    '/%00',
    '/../arrtemis-secret.txt',
  ])('traversal %s never serves outside the dir', async (path) => {
    const res = await app(base).request(p(path), html);
    expect(await res.text()).not.toContain('SECRET');
    expect([400, 404]).toContain(res.status);
  });

  test.each(['//index.html', '/index.html/', '/./index.html', '/assets/../index.html'])(
    'index.html variant %s gets the injected <base>',
    async (path) => {
      const res = await app(base).request(p(path), html);
      if (res.status === 200) {
        const body = await res.text();
        expect(body).toContain(`<base href="${href}" />`);
        expect(res.headers.get('cache-control')).toBe('no-cache');
      } else {
        expect([400, 404]).toContain(res.status);
      }
    },
  );

  test('index responses cannot be framed', async () => {
    for (const path of ['/', '/index.html', '/radarr/movies']) {
      const res = await app(base).request(p(path), html);
      expect(res.headers.get('content-security-policy'), path).toBe("frame-ancestors 'none'");
      expect(res.headers.get('x-frame-options'), path).toBe('DENY');
    }
  });

  test('/healthz is unauthenticated and does not need a session', async () => {
    const res = await app(base, {
      mode: 'password',
      username: 'u',
      passwordHash: 'x',
      sessionSecret: 's'.repeat(32),
    }).request(p('/healthz'));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });
});

test('outside the base path nothing is served', async () => {
  expect((await app('/arrtemis').request('/', html)).status).toBe(404);
  expect((await app('/arrtemis').request('/healthz')).status).toBe(404);
});

test('base path without trailing slash redirects, keeping the query', async () => {
  const res = await app('/arrtemis').request('/arrtemis?x=1', html);
  expect(res.status).toBe(308);
  expect(res.headers.get('location')).toBe('/arrtemis/?x=1');
});

test('API still requires a session under the base path', async () => {
  const a = app('/arrtemis', {
    mode: 'password',
    username: 'u',
    passwordHash: 'x',
    sessionSecret: 's'.repeat(32),
  });
  expect((await a.request('/arrtemis/api/services')).status).toBe(401);
});

test('no static routes when index.html is missing', async () => {
  const a = createApp({
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' },
    services: {},
    webDist: join(dir, 'nope'),
  });
  expect((await a.request('/healthz')).status).toBe(404);
});
