import { afterEach, expect, test } from 'vitest';
import { createApp } from './app.js';
import type { Config } from './config.js';
import { startFakeUpstream, type FakeUpstream } from './test/fake-upstream.js';
import { isSupported, type ServiceName, type ServiceStatus } from './types.js';
import { compareVersions } from './version.js';

const open: FakeUpstream[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((u) => u.close()));
});
const up = async (h: (req: Request) => Response | Promise<Response>) => {
  const u = await startFakeUpstream(h);
  open.push(u);
  return u;
};

const arr = (name: 'radarr' | 'sonarr' | 'prowlarr', url: string) =>
  ({ name, url, apiKey: 'KEY-' + name }) as const;
const qbit = (url: string) =>
  ({ name: 'qbittorrent', url, username: 'admin', password: 'PW' }) as const;
const cfg = (services: Config['services']): Config => ({
  port: 3000,
  basePath: '',
  trustProxy: false,
  auth: { mode: 'none' } as Config['auth'],
  services,
});
const loginOk = () => new Response('Ok.', { headers: { 'set-cookie': 'SID=s; path=/' } });
const isLogin = (r: Request) => new URL(r.url).pathname.endsWith('/auth/login');

async function statuses(c: Config, deps = {}) {
  const res = await createApp(c, deps).request('/api/services');
  expect(res.status).toBe(200);
  return (await res.json()) as ServiceStatus[];
}

test.each([
  ['radarr', '5.14.0.9383', true],
  ['radarr', '4.7.5.7809', false],
  ['sonarr', '4.0.11.2680', true],
  ['sonarr', '3.0.10.1567', false],
  ['prowlarr', '1.28.2.4885', true],
  ['qbittorrent', '5.0.2', true],
  ['qbittorrent', '4.6.7', false],
])('isSupported(%s, %s) = %s', (n, v, ok) => expect(isSupported(n as ServiceName, v)).toBe(ok));

test('version compare: numeric, leading v, missing parts, non-numeric', () => {
  expect(compareVersions('v5.0.2', '5.0.0')).toBeGreaterThan(0);
  expect(compareVersions('5.10.0', '5.9.0')).toBeGreaterThan(0);
  expect(compareVersions('5', '5.0.0')).toBe(0);
  expect(compareVersions('5.0.0.9999', '5.0.0')).toBe(0);
  expect(compareVersions('5.0.x', '5.0.0')).toBeUndefined();
  expect(isSupported('radarr', 'banana')).toBe(false);
});

test('only configured services listed, in fixed order radarr, sonarr, prowlarr, qbittorrent', async () => {
  const a = await up(() => Response.json({ version: '5.14.0.9383' }));
  const b = await up((r) => (isLogin(r) ? loginOk() : new Response('v5.0.2')));
  const out = await statuses(
    cfg({
      qbittorrent: qbit(b.url),
      prowlarr: arr('prowlarr', a.url),
      radarr: arr('radarr', a.url),
    }),
  );
  expect(out.map((s) => s.name)).toEqual(['radarr', 'prowlarr', 'qbittorrent']);
  expect(out[0]).toEqual({
    name: 'radarr',
    state: 'ok',
    version: '5.14.0.9383',
    minVersion: '5.0.0',
  });
  expect(out[2]).toEqual({
    name: 'qbittorrent',
    state: 'ok',
    version: '5.0.2',
    minVersion: '5.0.0',
  });
  expect(a.requests.map((r) => new URL(r.url).pathname).sort()).toEqual([
    '/api/v1/system/status',
    '/api/v3/system/status',
  ]);
  expect(a.requests[0]!.headers.get('x-api-key')).toMatch(/^KEY-/);
  expect(await statuses(cfg({}))).toEqual([]);
});

test('unsupported version keeps the version; response never leaks secrets', async () => {
  const a = await up(() => Response.json({ version: '4.7.5.7809' }));
  const res = await createApp(cfg({ radarr: arr('radarr', a.url) })).request('/api/services');
  const text = await res.text();
  expect(JSON.parse(text)).toEqual([
    { name: 'radarr', state: 'unsupported', version: '4.7.5.7809', minVersion: '5.0.0' },
  ]);
  expect(text).not.toContain(a.url);
  expect(text).not.toContain('KEY-');
});

test('401 from upstream → unauthorized; connection refused or timeout → unreachable', async () => {
  const unauth = await up(() => new Response('no', { status: 401 }));
  const boom = await up(() => new Response('x', { status: 500 }));
  const junk = await up(() => new Response('not json'));
  const badVer = await up(() => Response.json({ version: '5.x.1' }));
  const dead = await up(() => new Response('x'));
  const deadUrl = dead.url;
  await dead.close();
  const hang = await up(() => new Promise<Response>(() => {}));
  const qbadLogin = await up(() => new Response('Fails.'));

  const out = await statuses(
    cfg({
      radarr: arr('radarr', unauth.url),
      sonarr: arr('sonarr', deadUrl),
      prowlarr: arr('prowlarr', hang.url),
      qbittorrent: qbit(qbadLogin.url),
    }),
    { probeTimeoutMs: 200 },
  );
  expect(out.map((s) => [s.name, s.state])).toEqual([
    ['radarr', 'unauthorized'],
    ['sonarr', 'unreachable'],
    ['prowlarr', 'unreachable'],
    ['qbittorrent', 'unauthorized'],
  ]);
  const odd = await statuses(
    cfg({
      radarr: arr('radarr', boom.url),
      sonarr: arr('sonarr', junk.url),
      prowlarr: arr('prowlarr', badVer.url),
    }),
  );
  expect(odd.map((s) => s.state)).toEqual(['unreachable', 'unreachable', 'unreachable']);
  expect(odd.every((s) => s.version === undefined)).toBe(true);
});

test('one slow upstream does not delay others beyond the timeout', async () => {
  const fast = await up(() => Response.json({ version: '4.0.11.2680' }));
  const hang = await up(() => new Promise<Response>(() => {}));
  const t0 = Date.now();
  const out = await statuses(
    cfg({ radarr: arr('radarr', hang.url), sonarr: arr('sonarr', fast.url) }),
    { probeTimeoutMs: 300 },
  );
  expect(Date.now() - t0).toBeLessThan(2000);
  expect(out.map((s) => s.state)).toEqual(['unreachable', 'ok']);
});

test('qBittorrent probe shares the proxy session: one login total', async () => {
  const q = await up((r) => (isLogin(r) ? loginOk() : new Response('v5.0.2')));
  const app = createApp(cfg({ qbittorrent: qbit(q.url) }));
  await app.request('/api/services');
  await app.request('/api/qbittorrent/api/v2/app/version');
  await app.request('/api/services');
  expect(q.requests.filter(isLogin)).toHaveLength(1);
});

test('requires a session in password mode', async () => {
  const c = cfg({});
  c.auth = { mode: 'password', username: 'u', passwordHash: 'x', sessionSecret: 's' };
  expect((await createApp(c).request('/api/services')).status).toBe(401);
});

test('a failed qBittorrent login is cached for 30 s: status comes from the cache', async () => {
  let clock = 1_000_000;
  const now = () => clock;
  const q = await up(() => new Response('Unauthorized', { status: 401 }));
  const app = createApp(cfg({ qbittorrent: qbit(q.url) }), { now });
  const state = async () =>
    ((await (await app.request('/api/services')).json()) as ServiceStatus[])[0]!.state;
  expect(await state()).toBe('unauthorized');
  clock += 29_000;
  expect(await state()).toBe('unauthorized');
  expect(q.requests).toHaveLength(1);
});

test('a qBittorrent login network failure is cached as unreachable', async () => {
  let clock = 1_000_000;
  let calls = 0;
  const failing: typeof fetch = () => {
    calls++;
    return Promise.reject(new TypeError('fetch failed'));
  };
  const app = createApp(cfg({ qbittorrent: qbit('http://qbit.invalid') }), {
    now: () => clock,
    upstreamFetch: failing,
  });
  const state = async () =>
    ((await (await app.request('/api/services')).json()) as ServiceStatus[])[0]!.state;
  expect(await state()).toBe('unreachable');
  clock += 10_000;
  expect(await state()).toBe('unreachable');
  expect(calls).toBe(1);
  clock += 21_000;
  expect(await state()).toBe('unreachable');
  expect(calls).toBe(2);
});
