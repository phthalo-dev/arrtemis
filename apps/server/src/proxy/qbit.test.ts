import { afterEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import type { Config } from '../config.js';
import { startFakeUpstream, type FakeUpstream } from '../test/fake-upstream.js';

const PASSWORD = 'p@ss&word=1';
let ups: FakeUpstream | undefined;
afterEach(async () => {
  await ups?.close();
  ups = undefined;
});

function cfg(urlSuffix = '', password = PASSWORD): Config {
  return {
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' } as Config['auth'],
    services: ups
      ? {
          qbittorrent: {
            name: 'qbittorrent',
            url: ups.url + urlSuffix,
            username: 'admin',
            password,
          },
        }
      : {},
  };
}

const isLogin = (req: Request) => new URL(req.url).pathname.endsWith('/api/v2/auth/login');
const loginOk = (sid = 'abc') =>
  new Response('Ok.', { headers: { 'set-cookie': `SID=${sid}; HttpOnly; path=/` } });
const logins = () => ups!.requests.filter(isLogin);

test('logs in lazily via POST /api/v2/auth/login form body and reuses SID', async () => {
  ups = await startFakeUpstream((req) =>
    isLogin(req) ? loginOk('s1') : Response.json({ ok: true }),
  );
  const app = createApp(cfg());
  expect(ups.requests).toHaveLength(0);
  const r1 = await app.request('/api/qbittorrent/api/v2/torrents/info?filter=all');
  const r2 = await app.request('/api/qbittorrent/api/v2/app/version');
  expect(r1.status).toBe(200);
  expect(await r1.json()).toEqual({ ok: true });
  expect(r2.status).toBe(200);
  expect(logins()).toHaveLength(1);
  const login = logins()[0]!;
  expect(login.method).toBe('POST');
  expect(login.headers.get('content-type')).toBe('application/x-www-form-urlencoded');
  const form = new URLSearchParams(await login.text());
  expect(form.get('username')).toBe('admin');
  expect(form.get('password')).toBe(PASSWORD);
  const proxied = ups.requests.filter((r) => !isLogin(r));
  expect(proxied).toHaveLength(2);
  for (const r of proxied) expect(r.headers.get('cookie')).toBe('SID=s1');
  const u = new URL(proxied[0]!.url);
  expect(u.pathname + u.search).toBe('/api/v2/torrents/info?filter=all');
});

test('accepts QBT_SID_<port> cookie names and keeps the URL prefix', async () => {
  ups = await startFakeUpstream((req) =>
    isLogin(req)
      ? new Response('Ok.', { headers: { 'set-cookie': 'QBT_SID_8080=zzz; path=/' } })
      : Response.json({}),
  );
  const app = createApp(cfg('/qbt'));
  await app.request('/api/qbittorrent/api/v2/app/version');
  expect(new URL(ups.requests[0]!.url).pathname).toBe('/qbt/api/v2/auth/login');
  expect(ups.requests[1]!.headers.get('cookie')).toBe('QBT_SID_8080=zzz');
  expect(new URL(ups.requests[1]!.url).pathname).toBe('/qbt/api/v2/app/version');
});

test('on 403 re-logs in once and retries with the body; second 403 is returned as 403', async () => {
  let n = 0;
  ups = await startFakeUpstream((req) => {
    if (isLogin(req)) return loginOk(`s${++n}`);
    return req.headers.get('cookie') === 'SID=s2'
      ? Response.json({ ok: 1 })
      : new Response('no', { status: 403 });
  });
  const app = createApp(cfg());
  const r = await app.request('/api/qbittorrent/api/v2/torrents/pause', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'hashes=abc',
  });
  expect(r.status).toBe(200);
  expect(logins()).toHaveLength(2);
  const posts = ups.requests.filter((q) => !isLogin(q));
  expect(posts).toHaveLength(2);
  expect(await posts[0]!.text()).toBe('hashes=abc');
  expect(await posts[1]!.text()).toBe('hashes=abc');

  // always 403 → one retry only, 403 returned
  await ups.close();
  ups = await startFakeUpstream((req) =>
    isLogin(req) ? loginOk() : new Response('forbidden', { status: 403 }),
  );
  const app2 = createApp(cfg());
  const r2 = await app2.request('/api/qbittorrent/api/v2/app/version');
  expect(r2.status).toBe(403);
  expect(logins()).toHaveLength(2);
  expect(ups.requests.filter((q) => !isLogin(q))).toHaveLength(2);
});

test('login failure ("Fails." body) → 502 upstream_auth_failed', async () => {
  ups = await startFakeUpstream(() => new Response('Fails.'));
  const app = createApp(cfg());
  const r = await app.request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_auth_failed' });
  await ups.close();
  ups = await startFakeUpstream(() => new Response('Forbidden', { status: 403 }));
  const r2 = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/version');
  expect(r2.status).toBe(502);
  expect(await r2.json()).toEqual({ error: 'upstream_auth_failed' });
});

test('sets Referer and Origin to the upstream origin (qBittorrent CSRF check)', async () => {
  ups = await startFakeUpstream((req) => (isLogin(req) ? loginOk() : Response.json({})));
  const app = createApp(cfg('/qbt'));
  await app.request('/api/qbittorrent/api/v2/app/version', {
    headers: { origin: 'http://evil', referer: 'http://evil/x' },
  });
  for (const r of ups.requests) {
    expect(r.headers.get('referer')).toBe(ups.url);
    expect(r.headers.get('origin')).toBe(ups.url);
  }
});

test('SID cookie and password never reach the browser; browser creds are not forwarded', async () => {
  ups = await startFakeUpstream((req) =>
    isLogin(req)
      ? loginOk('secretsid')
      : new Response('version 5.3.1', {
          headers: { 'set-cookie': 'SID=other; path=/', 'x-leak': PASSWORD, 'x-ok': 'fine' },
        }),
  );
  const app = createApp(cfg());
  const r = await app.request('/api/qbittorrent/api/v2/app/version', {
    headers: {
      cookie: 'arrtemis_session=browser',
      authorization: 'Bearer x',
      'x-api-key': 'k',
    },
  });
  expect(r.headers.get('set-cookie')).toBeNull();
  // Header values are scrubbed, not dropped (M7).
  expect(r.headers.get('x-leak')).toBe('********');
  expect(r.headers.get('x-ok')).toBe('fine');
  expect(await r.text()).toBe('version 5.3.1');
  const proxied = ups.requests[1]!;
  expect(proxied.headers.get('cookie')).toBe('SID=secretsid');
  expect(proxied.headers.get('authorization')).toBeNull();
  expect(proxied.headers.get('x-api-key')).toBeNull();
  const nonLogin = ups.requests.filter((q) => !isLogin(q));
  for (const q of nonLogin) expect(`${q.url}${await q.text()}`).not.toContain('p%40ss');
});

test('concurrent requests during login share one login', async () => {
  ups = await startFakeUpstream(async (req) => {
    if (isLogin(req)) {
      await new Promise((res) => setTimeout(res, 100));
      return loginOk();
    }
    return Response.json({});
  });
  const app = createApp(cfg());
  const rs = await Promise.all(
    [1, 2, 3, 4].map((i) => app.request(`/api/qbittorrent/api/v2/app/version?i=${i}`)),
  );
  expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200]);
  expect(logins()).toHaveLength(1);
});

test('unconfigured qBittorrent → 404 service_not_configured; traversal → 400', async () => {
  const app = createApp(cfg());
  const r = await app.request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({ error: 'service_not_configured' });
  ups = await startFakeUpstream(() => loginOk());
  const r2 = await createApp(cfg()).request('/api/qbittorrent/api/%2e%2e%2fetc');
  expect(r2.status).toBe(400);
  const r3 = await createApp(cfg()).request('/api/qbittorrent/%2e%2e/etc');
  expect([400, 404]).toContain(r3.status);
  expect(ups.requests).toHaveLength(0);
});

test('unreachable upstream → 502 upstream_unreachable', async () => {
  ups = await startFakeUpstream(() => loginOk());
  const c = cfg();
  await ups.close();
  const r = await createApp(c).request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_unreachable' });
  ups = undefined;
});

test('login: 204 empty body with SID cookie succeeds (qBittorrent 5.3)', async () => {
  ups = await startFakeUpstream((req) =>
    isLogin(req)
      ? new Response(null, { status: 204, headers: { 'set-cookie': 'SID=n1; path=/' } })
      : Response.json({ ok: true }),
  );
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(200);
  expect(ups.requests[1]!.headers.get('cookie')).toBe('SID=n1');
});

test('login: 401 Unauthorized → 502 upstream_auth_failed', async () => {
  ups = await startFakeUpstream(() => new Response('Unauthorized', { status: 401 }));
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_auth_failed' });
});

test('login: 204 without a SID cookie → upstream_auth_failed', async () => {
  ups = await startFakeUpstream(() => new Response(null, { status: 204 }));
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_auth_failed' });
});

const live = process.env.QBIT_LIVE_URL;
test.skipIf(!live)('live qBittorrent: proxied app/version works', async () => {
  const config: Config = {
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' } as Config['auth'],
    services: {
      qbittorrent: {
        name: 'qbittorrent',
        url: live!,
        username: process.env.QBIT_LIVE_USER ?? 'admin',
        password: process.env.QBIT_LIVE_PASS ?? '',
      },
    },
  };
  const r = await createApp(config).request('/api/qbittorrent/api/v2/app/version');
  console.log('live version', r.status, await r.clone().text());
  expect(r.status).toBe(200);
});

test.each([
  'api/v2/auth/login',
  'api/v2/auth/logout',
  'API/V2/Auth/login',
  'api/v2//auth/login',
  'api/v2/auth',
  '',
  'index.html',
  'api/v1/x',
])('path %j is not proxied → 404 not_found, qBittorrent never contacted', async (path) => {
  ups = await startFakeUpstream((req) => (isLogin(req) ? loginOk() : Response.json({})));
  const r = await createApp(cfg()).request(`/api/qbittorrent/${path}`, {
    method: 'POST',
    body: 'username=admin&password=x',
  });
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({ error: 'not_found' });
  expect(ups.requests).toHaveLength(0);
});

test('the password is scrubbed from header values but bodies pass through untouched', async () => {
  // qBittorrent's Web API never returns the WebUI password, and scrubbing bodies corrupts JSON
  // whenever a short password collides with ordinary data (numbers, names).
  ups = await startFakeUpstream((req) =>
    isLogin(req)
      ? loginOk()
      : Response.json({ save_path: '/downloads' }, { headers: { 'x-echo': `pw=${PASSWORD}` } }),
  );
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/preferences');
  expect(r.headers.get('x-echo')).toBe('pw=********');
  expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  expect(r.headers.get('content-security-policy')).toBe('sandbox');
  expect(await r.json()).toEqual({ save_path: '/downloads' });
});

test('a short numeric password never corrupts bodies or numeric headers', async () => {
  const body = JSON.stringify([{ name: 'Show 123456', size: 1234567, hash: 'ab123456cd' }]);
  ups = await startFakeUpstream((req) =>
    isLogin(req)
      ? loginOk()
      : new Response(body, {
          headers: {
            'content-type': 'application/json',
            'content-length': String(body.length),
            'x-total': '1234567',
          },
        }),
  );
  const r = await createApp(cfg('', '123456')).request('/api/qbittorrent/api/v2/torrents/info');
  expect(r.status).toBe(200);
  expect(await r.text()).toBe(body);
  expect(r.headers.get('x-total')).toBe('1234567');
});

test('upstream 401 on an API call → 502 upstream_unauthorized, never a 401', async () => {
  ups = await startFakeUpstream((req) =>
    isLogin(req) ? loginOk() : new Response('Unauthorized', { status: 401 }),
  );
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_unauthorized', service: 'qbittorrent' });
});

test('request bodies over 100 MB → 413 payload_too_large', async () => {
  ups = await startFakeUpstream((req) => (isLogin(req) ? loginOk() : Response.json({})));
  const r = await createApp(cfg()).request('/api/qbittorrent/api/v2/torrents/add', {
    method: 'POST',
    headers: { 'content-length': String(100 * 1024 * 1024 + 1) },
    body: 'x',
  });
  expect(r.status).toBe(413);
  expect(await r.json()).toEqual({ error: 'payload_too_large' });
  expect(ups.requests).toHaveLength(0);
});

test('after a failed login, requests fail fast for 30 s, then login is retried', async () => {
  let clock = 1_000_000;
  let accept = false;
  ups = await startFakeUpstream((req) => {
    if (isLogin(req)) return accept ? loginOk() : new Response('Unauthorized', { status: 401 });
    return Response.json({ ok: true });
  });
  const app = createApp(cfg(), { now: () => clock });
  const get = () => app.request('/api/qbittorrent/api/v2/app/version');

  expect((await get()).status).toBe(502);
  expect(logins()).toHaveLength(1);

  accept = true; // fixed upstream-side, but we must not hammer qBittorrent inside the window
  clock += 29_999;
  const r = await get();
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_auth_failed' });
  expect(ups.requests).toHaveLength(1);

  clock += 1;
  const ok = await get();
  expect(ok.status).toBe(200);
  expect(logins()).toHaveLength(2);
});

test('stale session: concurrent requests that both get 403 trigger a single re-login', async () => {
  let n = 0;
  let stale = false;
  ups = await startFakeUpstream(async (req) => {
    if (isLogin(req)) return loginOk(`s${++n}`);
    if (stale && req.headers.get('cookie') === 'SID=s1') {
      await new Promise((res) => setTimeout(res, 30));
      return new Response('Forbidden', { status: 403 });
    }
    return Response.json({ ok: true });
  });
  const app = createApp(cfg());
  expect((await app.request('/api/qbittorrent/api/v2/app/version')).status).toBe(200);
  stale = true;
  const rs = await Promise.all(
    [1, 2, 3].map((i) => app.request(`/api/qbittorrent/api/v2/app/version?i=${i}`)),
  );
  expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
  expect(logins()).toHaveLength(2);
});

test('BASE_PATH=/arrtemis: qBittorrent proxied under the prefix; the bare path is 404', async () => {
  ups = await startFakeUpstream((req) => (isLogin(req) ? loginOk() : new Response('v5.3.1')));
  const app = createApp({ ...cfg(), basePath: '/arrtemis' });
  const r = await app.request('/arrtemis/api/qbittorrent/api/v2/app/version');
  expect(r.status).toBe(200);
  expect(await r.text()).toBe('v5.3.1');
  expect(new URL(ups.requests[1]!.url).pathname).toBe('/api/v2/app/version');
  expect((await app.request('/api/qbittorrent/api/v2/app/version')).status).toBe(404);
  expect(ups.requests).toHaveLength(2);
});
