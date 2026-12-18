import { hash } from '@node-rs/argon2';
import { gzipSync } from 'node:zlib';
import { afterEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import type { Config } from '../config.js';
import { startFakeUpstream, type FakeUpstream } from '../test/fake-upstream.js';

const KEY = 'sekrit-key-123';
let ups: FakeUpstream | undefined;
afterEach(async () => {
  await ups?.close();
  ups = undefined;
});

function cfg(over: Partial<Config> = {}, urlSuffix = ''): Config {
  return {
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' } as Config['auth'],
    services: ups ? { radarr: { name: 'radarr', url: ups.url + urlSuffix, apiKey: KEY } } : {},
    ...over,
  };
}

test('forwards path, query, method, body; injects X-Api-Key', async () => {
  ups = await startFakeUpstream(() => Response.json({ ok: 1 }));
  const app = createApp(cfg());
  const r = await app.request('/api/radarr/api/v3/movie?x=1', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ a: 1 }),
  });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: 1 });
  const req = ups.requests[0]!;
  expect(req.method).toBe('POST');
  const u = new URL(req.url);
  expect(u.pathname + u.search).toBe('/api/v3/movie?x=1');
  expect(req.headers.get('x-api-key')).toBe(KEY);
  expect(await req.text()).toBe('{"a":1}');
});

test('keeps the upstream URL prefix', async () => {
  ups = await startFakeUpstream(() => Response.json({}));
  const app = createApp(cfg({}, '/radarr'));
  await app.request('/api/radarr/api/v3/system/status');
  expect(new URL(ups.requests[0]!.url).pathname).toBe('/radarr/api/v3/system/status');
});

test('client-supplied apikey query param and X-Api-Key header are stripped/replaced', async () => {
  ups = await startFakeUpstream(() => Response.json({}));
  const app = createApp(cfg());
  await app.request('/api/radarr/api/v3/movie?apikey=evil&a=1&ApiKey=evil2&b=2', {
    headers: {
      'x-api-key': 'evil',
      cookie: 'arrtemis_session=abc',
      authorization: 'Bearer x',
      'x-forwarded-for': '1.2.3.4',
      referer: 'http://x/',
    },
  });
  const req = ups.requests[0]!;
  const u = new URL(req.url);
  expect(u.search).toBe('?a=1&b=2');
  expect(req.headers.get('x-api-key')).toBe(KEY);
  expect(req.headers.get('cookie')).toBeNull();
  expect(req.headers.get('authorization')).toBeNull();
  expect(req.headers.get('x-forwarded-for')).toBeNull();
  expect(req.headers.get('referer')).toBeNull();
});

test('upstream status and JSON body pass through unchanged (e.g. 400 validation errors)', async () => {
  const body = [{ propertyName: 'Title', errorMessage: 'bad' }];
  ups = await startFakeUpstream(() => Response.json(body, { status: 400 }));
  const r = await createApp(cfg()).request('/api/radarr/api/v3/movie', {
    method: 'POST',
    body: '{}',
  });
  expect(r.status).toBe(400);
  expect(r.headers.get('content-type')).toMatch(/application\/json/);
  expect(await r.json()).toEqual(body);
});

test('unconfigured service → 404 {error:"service_not_configured"}', async () => {
  const r = await createApp(cfg()).request('/api/sonarr/api/v3/series');
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({ error: 'service_not_configured' });
});

test('upstream unreachable → 502 {error:"upstream_unreachable"}', async () => {
  ups = await startFakeUpstream(() => new Response('x'));
  const config = cfg();
  await ups.close();
  const r = await createApp(config).request('/api/radarr/api/v3/movie');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_unreachable' });
  ups = undefined;
});

test('upstream timeout → 504 {error:"upstream_timeout"}', async () => {
  ups = await startFakeUpstream(() => new Promise<Response>(() => {}));
  const app = createApp(cfg(), { upstreamTimeoutMs: 100 });
  const r = await app.request('/api/radarr/api/v3/movie');
  expect(r.status).toBe(504);
  expect(await r.json()).toEqual({ error: 'upstream_timeout' });
});

test('requires a session in password mode → 401', async () => {
  ups = await startFakeUpstream(() => Response.json({}));
  const auth: Config['auth'] = {
    mode: 'password',
    username: 'admin',
    passwordHash: await hash('pw'),
    sessionSecret: 's'.repeat(32),
  };
  const r = await createApp(cfg({ auth })).request('/api/radarr/api/v3/movie');
  expect(r.status).toBe(401);
  expect(ups.requests).toHaveLength(0);
});

test('MediaCover responses get Cache-Control: public, max-age=604800', async () => {
  ups = await startFakeUpstream((req) =>
    new URL(req.url).pathname.startsWith('/MediaCover')
      ? new Response('img', {
          headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-cache' },
        })
      : new Response('x'),
  );
  const app = createApp(cfg());
  const r = await app.request('/api/radarr/MediaCover/1/poster.jpg');
  expect(r.headers.get('cache-control')).toBe('public, max-age=604800');
  expect(r.headers.get('content-type')).toBe('image/jpeg');
  expect(await r.text()).toBe('img');
  const other = await app.request('/api/radarr/api/v3/movie');
  expect(other.headers.get('cache-control')).toBeNull();
});

test('API key never appears in any response header or body', async () => {
  ups = await startFakeUpstream(
    () =>
      new Response('ok', {
        headers: { 'set-cookie': 'a=b', 'x-leak': `key=${KEY}`, 'x-fine': 'yes' },
      }),
  );
  const app = createApp(cfg());
  const r = await app.request('/api/radarr/api/v3/movie');
  expect(r.headers.get('set-cookie')).toBeNull();
  // Header values are scrubbed, not dropped (M7).
  expect(r.headers.get('x-leak')).toBe('key=********');
  expect(r.headers.get('x-fine')).toBe('yes');
  const dump = JSON.stringify([...r.headers.entries()]) + (await r.text());
  expect(dump).not.toContain(KEY);
});

test('API key in config/host body never reaches the client', async () => {
  ups = await startFakeUpstream(() => Response.json({ apiKey: KEY }));
  const r = await createApp(cfg()).request('/api/radarr/api/v3/config/host');
  expect(await r.text()).not.toContain(KEY);
});

test('rejects path traversal out of the service prefix', async () => {
  ups = await startFakeUpstream(() => Response.json({}));
  const r = await createApp(cfg({}, '/radarr')).request('/api/radarr/%2e%2e/secret');
  expect([400, 404]).toContain(r.status);
  expect(ups.requests).toHaveLength(0);
});

test('gzip upstream: decoded body, no content-encoding, accept-encoding not forwarded', async () => {
  const payload = { hello: 'world', n: [1, 2, 3] };
  const gz = gzipSync(JSON.stringify(payload));
  ups = await startFakeUpstream(
    () =>
      new Response(gz, {
        headers: {
          'content-type': 'application/json',
          'content-encoding': 'gzip',
          'content-length': String(gz.length),
        },
      }),
  );
  const r = await createApp(cfg()).request('/api/radarr/api/v3/movie', {
    headers: { 'accept-encoding': 'gzip, br' },
  });
  expect(r.headers.get('content-encoding')).toBeNull();
  expect(await r.json()).toEqual(payload);
  expect(ups.requests[0]!.headers.get('accept-encoding')).not.toMatch(/br/);
});

test('GET config/host redacts apiKey (radarr v3 and prowlarr v1)', async () => {
  ups = await startFakeUpstream(() =>
    Response.json({ id: 1, apiKey: KEY, port: 7878, authenticationMethod: 'none' }),
  );
  const config = cfg();
  config.services.prowlarr = { name: 'prowlarr', url: ups.url, apiKey: KEY };
  const app = createApp(config);
  for (const path of ['/api/radarr/api/v3/config/host', '/api/prowlarr/api/v1/config/host']) {
    const r = await app.request(path);
    const text = await r.text();
    expect(text).not.toContain(KEY);
    expect(JSON.parse(text)).toEqual({
      id: 1,
      apiKey: '********',
      port: 7878,
      authenticationMethod: 'none',
    });
  }
});

test('PUT config/host: "********" is replaced by the real key; other values pass unchanged', async () => {
  ups = await startFakeUpstream(() => Response.json({ id: 1, apiKey: KEY }));
  const app = createApp(cfg());
  const put = (apiKey: string) =>
    app.request('/api/radarr/api/v3/config/host/1', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 1, apiKey, port: 1 }),
    });
  const r1 = await put('********');
  expect(await r1.text()).not.toContain(KEY);
  expect(JSON.parse(await ups.requests[0]!.text())).toEqual({ id: 1, apiKey: KEY, port: 1 });
  await put('brand-new-key');
  expect(JSON.parse(await ups.requests[1]!.text())).toEqual({
    id: 1,
    apiKey: 'brand-new-key',
    port: 1,
  });
});

test('timeout applies to headers only: slow body streams past it still complete', async () => {
  ups = await startFakeUpstream(() => {
    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(ctl) {
        for (const part of ['a', 'b', 'c']) {
          ctl.enqueue(enc.encode(part));
          await new Promise((res) => setTimeout(res, 120));
        }
        ctl.close();
      },
    });
    return new Response(stream);
  });
  const app = createApp(cfg(), { upstreamTimeoutMs: 150 });
  const r = await app.request('/api/radarr/api/v3/system/backup/x.zip');
  expect(r.status).toBe(200);
  expect(await r.text()).toBe('abc');
});

const VARIANTS = [
  'api/v3/Config/Host',
  'api/v3/config/host/',
  'api/v3/conf%69g/host',
  'api/v3/config//HOST/',
];

test.each(VARIANTS)('config/host path variant %s: GET redacted', async (path) => {
  ups = await startFakeUpstream(() => Response.json({ ApiKey: KEY, port: 1 }));
  const r = await createApp(cfg()).request(`/api/radarr/${path}`);
  const text = await r.text();
  expect(text).not.toContain(KEY);
  expect(JSON.parse(text)).toEqual({ ApiKey: '********', port: 1 });
});

test.each(VARIANTS)('config/host path variant %s: PUT substitutes real key', async (path) => {
  ups = await startFakeUpstream(() => Response.json({ apiKey: KEY }));
  const r = await createApp(cfg()).request(`/api/radarr/${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ APIKEY: '********', port: 1 }),
  });
  expect(await r.text()).not.toContain(KEY);
  expect(JSON.parse(await ups.requests[0]!.text())).toEqual({ APIKEY: KEY, port: 1 });
});

test.each([
  'initialize.json',
  'initialize.js',
  '',
  'login',
  'api/v1/system/status',
  'ApI/V3x/system/status',
  'api%2Fv3/system/status',
  'backup/manual/x.zip',
])('path outside the allowlist (%j) → 404 not_found, upstream never contacted', async (path) => {
  ups = await startFakeUpstream(() => Response.json({ apiKey: KEY }));
  const r = await createApp(cfg()).request(`/api/radarr/${path}`);
  expect(r.status).toBe(404);
  expect(await r.json()).toEqual({ error: 'not_found' });
  expect(ups.requests).toHaveLength(0);
});

test('allowlist is case-insensitive and Prowlarr uses api/v1', async () => {
  ups = await startFakeUpstream(() => Response.json({ ok: 1 }));
  const config = cfg();
  config.services.prowlarr = { name: 'prowlarr', url: ups.url, apiKey: KEY };
  const app = createApp(config);
  expect((await app.request('/api/radarr/API/V3/movie')).status).toBe(200);
  expect((await app.request('/api/radarr/mediacover/1/poster.jpg')).status).toBe(200);
  expect((await app.request('/api/prowlarr/api/v1/indexer')).status).toBe(200);
  expect((await app.request('/api/prowlarr/api/v3/indexer')).status).toBe(404);
  expect(ups.requests).toHaveLength(3);
});

test('the configured API key is scrubbed from text and JSON bodies (stream split across chunks)', async () => {
  ups = await startFakeUpstream((req) => {
    if (new URL(req.url).pathname.endsWith('/text')) {
      const enc = new TextEncoder();
      const parts = ['{"a":"', KEY.slice(0, 5), KEY.slice(5), '","b":"x', KEY, '"}'];
      const stream = new ReadableStream<Uint8Array>({
        async start(ctl) {
          for (const p of parts) {
            ctl.enqueue(enc.encode(p));
            await new Promise((res) => setTimeout(res, 5));
          }
          ctl.close();
        },
      });
      return new Response(stream, { headers: { 'content-type': 'application/json' } });
    }
    return new Response(`key is ${KEY}.`, { headers: { 'content-type': 'text/plain' } });
  });
  const app = createApp(cfg());
  const j = await app.request('/api/radarr/api/v3/text');
  expect(await j.json()).toEqual({ a: '********', b: 'x********' });
  const t = await app.request('/api/radarr/api/v3/plain');
  expect(t.headers.get('content-length')).toBeNull();
  expect(await t.text()).toBe('key is ********.');
});

test('MediaCover binary bodies stream through byte-for-byte (no scrubbing)', async () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0x00, ...new TextEncoder().encode(KEY), 0x80]);
  ups = await startFakeUpstream(
    () =>
      new Response(bytes, {
        headers: { 'content-type': 'image/jpeg', 'content-length': String(bytes.length) },
      }),
  );
  const r = await createApp(cfg()).request('/api/radarr/MediaCover/1/poster.jpg');
  expect(r.status).toBe(200);
  expect(r.headers.get('content-length')).toBe(String(bytes.length));
  expect(new Uint8Array(await r.arrayBuffer())).toEqual(bytes);
});

test('every proxied response is nosniff and sandboxed', async () => {
  ups = await startFakeUpstream(
    () => new Response('<h1>x</h1>', { headers: { 'content-type': 'text/html' } }),
  );
  const r = await createApp(cfg()).request('/api/radarr/api/v3/movie');
  expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  expect(r.headers.get('content-security-policy')).toBe('sandbox');
});

test('upstream 401 (rejected API key) → 502 upstream_unauthorized, never a 401', async () => {
  ups = await startFakeUpstream(() => new Response('Unauthorized', { status: 401 }));
  const r = await createApp(cfg()).request('/api/radarr/api/v3/movie');
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_unauthorized', service: 'radarr' });
});

test('request bodies over 100 MB → 413 payload_too_large (content-length and chunked)', async () => {
  ups = await startFakeUpstream(() => Response.json({}));
  const app = createApp(cfg());
  const r1 = await app.request('/api/radarr/api/v3/movie', {
    method: 'POST',
    headers: { 'content-length': String(100 * 1024 * 1024 + 1) },
    body: 'x',
  });
  expect(r1.status).toBe(413);
  expect(await r1.json()).toEqual({ error: 'payload_too_large' });

  const mb = new Uint8Array(1024 * 1024);
  let sent = 0;
  const chunked = new ReadableStream<Uint8Array>({
    pull(ctl) {
      if (sent++ > 100) ctl.close();
      else ctl.enqueue(mb);
    },
  });
  const r2 = await app.request('/api/radarr/api/v3/movie', {
    method: 'POST',
    body: chunked,
    duplex: 'half',
  } as RequestInit);
  expect(r2.status).toBe(413);
  expect(ups.requests).toHaveLength(0);
});

test('BASE_PATH=/arrtemis: REST proxied under the prefix; the bare path is 404', async () => {
  ups = await startFakeUpstream(() => Response.json({ ok: 1 }));
  const app = createApp(cfg({ basePath: '/arrtemis' }));
  const r = await app.request('/arrtemis/api/radarr/api/v3/movie?x=1');
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ok: 1 });
  const u = new URL(ups.requests[0]!.url);
  expect(u.pathname + u.search).toBe('/api/v3/movie?x=1');
  expect((await app.request('/api/radarr/api/v3/movie')).status).toBe(404);
  expect(ups.requests).toHaveLength(1);
});
