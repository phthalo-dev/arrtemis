import { hash } from '@node-rs/argon2';
import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { connect } from 'node:net';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { createApp } from '../app.js';
import type { Config } from '../config.js';
import { startFakeUpstream, type FakeUpstream } from '../test/fake-upstream.js';
import { attachSignalrProxy } from './signalr.js';

const KEY = 'sekrit-key-123';
const SECRET = 's'.repeat(32);
let passwordHash = '';
beforeAll(async () => {
  passwordHash = await hash('pw');
});

let server: Server | undefined;
let upstreamWss: WebSocketServer | undefined;
let httpUps: FakeUpstream | undefined;
const clients: WebSocket[] = [];

afterEach(async () => {
  for (const c of clients.splice(0)) c.terminate();
  upstreamWss?.clients.forEach((c) => c.terminate());
  await new Promise<void>((r) => (upstreamWss ? upstreamWss.close(() => r()) : r()));
  upstreamWss = undefined;
  await new Promise<void>((r) => {
    if (!server) return r();
    server.closeAllConnections();
    server.close(() => r());
  });
  server = undefined;
  await httpUps?.close();
  httpUps = undefined;
});

interface UpstreamSeen {
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  ws?: WebSocket;
}

async function startUpstreamWs(): Promise<{ port: number; seen: UpstreamSeen }> {
  const seen: UpstreamSeen = {};
  upstreamWss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => upstreamWss!.once('listening', () => r()));
  upstreamWss.on('connection', (ws, req) => {
    seen.url = req.url;
    seen.headers = req.headers;
    seen.ws = ws;
    ws.on('message', (data, isBinary) => ws.send(data, { binary: isBinary }));
  });
  return { port: (upstreamWss.address() as AddressInfo).port, seen };
}

async function startProxy(config: Config, now?: () => number): Promise<number> {
  const app = createApp(config, now ? { now } : {});
  server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
  await new Promise<void>((r) => server!.once('listening', () => r()));
  attachSignalrProxy(server, config);
  return (server.address() as AddressInfo).port;
}

const passwordCfg = (services: Config['services'], basePath = ''): Config => ({
  port: 0,
  basePath,
  trustProxy: false,
  auth: { mode: 'password', username: 'admin', passwordHash, sessionSecret: SECRET },
  services,
});
const noneCfg = (services: Config['services'], basePath = ''): Config => ({
  port: 0,
  basePath,
  trustProxy: false,
  auth: { mode: 'none' },
  services,
});

async function loginCookie(config: Config): Promise<string> {
  const app = createApp(config);
  const r = await app.request(`${config.basePath}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'pw' }),
  });
  expect(r.status).toBe(204);
  return r.headers.get('set-cookie')!.split(';')[0]!;
}

/** Sends a raw upgrade request and returns the response status line. */
function rawUpgrade(
  port: number,
  path: string,
  headers: Record<string, string | undefined> = {},
  method = 'GET',
) {
  return new Promise<{ status: number; closed: boolean }>((resolve, reject) => {
    const sock = connect(port, '127.0.0.1');
    let buf = '';
    sock.on('connect', () => {
      const h = {
        Host: `127.0.0.1:${port}`,
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        ...headers,
      };
      sock.write(
        `${method} ${path} HTTP/1.1\r\n${Object.entries(h)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${k}: ${v}`)
          .join('\r\n')}\r\n\r\n`,
      );
    });
    sock.on('data', (d) => (buf += d.toString()));
    sock.on('error', reject);
    sock.on('close', () =>
      resolve({ status: Number(/^HTTP\/1\.1 (\d+)/.exec(buf)?.[1]), closed: true }),
    );
  });
}

function open(url: string, opts?: ConstructorParameters<typeof WebSocket>[2]): Promise<WebSocket> {
  const ws = new WebSocket(url, opts);
  clients.push(ws);
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
    ws.once('unexpected-response', (_req, res) => reject(new Error(`status ${res.statusCode}`)));
  });
}

test('upgrade without valid session is rejected with 401 (password mode)', async () => {
  const up = await startUpstreamWs();
  const config = passwordCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  const none = await rawUpgrade(port, '/signalr/radarr/messages?id=1');
  expect(none).toEqual({ status: 401, closed: true });
  const bad = await rawUpgrade(port, '/signalr/radarr/messages?id=1', {
    Cookie: 'arrtemis_session=garbage.AAAA',
  });
  expect(bad.status).toBe(401);
  expect(up.seen.url).toBeUndefined();
});

test('valid session connects; upstream gets configured API key, client token and cookies ignored', async () => {
  const up = await startUpstreamWs();
  const config = passwordCfg(
    { radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY } },
    '/arr',
  );
  const cookie = await loginCookie(config);
  const port = await startProxy(config);
  await open(
    `ws://127.0.0.1:${port}/arr/signalr/radarr/messages?id=abc&access_token=evil&apikey=evil2&transport=WebSockets`,
    { headers: { Cookie: cookie, Origin: `http://127.0.0.1:${port}` } },
  );
  const u = new URL(up.seen.url!, 'http://x');
  expect(u.pathname).toBe('/signalr/messages');
  expect(u.searchParams.getAll('access_token')).toEqual([KEY]);
  expect(u.searchParams.has('apikey')).toBe(false);
  expect(u.searchParams.get('id')).toBe('abc');
  expect(u.searchParams.get('transport')).toBe('WebSockets');
  expect(up.seen.headers?.cookie).toBeUndefined();
});

test('keeps the upstream URL prefix', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    sonarr: { name: 'sonarr', url: `http://127.0.0.1:${up.port}/sonarr`, apiKey: KEY },
  });
  const port = await startProxy(config);
  await open(`ws://127.0.0.1:${port}/signalr/sonarr/messages?id=1`);
  expect(new URL(up.seen.url!, 'http://x').pathname).toBe('/sonarr/signalr/messages');
});

test('frames relay both directions (text and binary); closing either side closes the other', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  const ws = await open(`ws://127.0.0.1:${port}/signalr/radarr/messages?id=1`);

  const text = new Promise<{ d: string; bin: boolean }>((r) =>
    ws.once('message', (d, bin) => r({ d: d.toString(), bin })),
  );
  ws.send('hello');
  expect(await text).toEqual({ d: 'hello', bin: false });

  const bin = new Promise<{ d: Buffer; bin: boolean }>((r) =>
    ws.once('message', (d, b) => r({ d: d as Buffer, bin: b })),
  );
  ws.send(Buffer.from([1, 2, 3]), { binary: true });
  const got = await bin;
  expect(got.bin).toBe(true);
  expect([...got.d]).toEqual([1, 2, 3]);

  // upstream-initiated message
  const pushed = new Promise<string>((r) => ws.once('message', (d) => r(d.toString())));
  up.seen.ws!.send('push');
  expect(await pushed).toBe('push');

  // client closes -> upstream sees close with the same code
  const upClosed = new Promise<number>((r) => up.seen.ws!.once('close', (code) => r(code)));
  ws.close(4001, 'bye');
  expect(await upClosed).toBe(4001);
});

test('upstream closing closes the client (code propagated; invalid codes -> 1011)', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  const ws = await open(`ws://127.0.0.1:${port}/signalr/radarr/messages?id=1`);
  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  up.seen.ws!.close(4002, 'server done');
  expect(await closed).toBe(4002);

  const ws2 = await open(`ws://127.0.0.1:${port}/signalr/radarr/messages?id=2`);
  const closed2 = new Promise<number>((r) => ws2.once('close', (code) => r(code)));
  up.seen.ws!.terminate(); // abnormal (1006) on the proxy's upstream socket
  // the latest connection is ws2's upstream
  expect(await closed2).toBe(1011);
});

test('unknown or unconfigured service -> 404 and socket destroyed', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  expect(await rawUpgrade(port, '/signalr/nope/messages')).toEqual({ status: 404, closed: true });
  expect(await rawUpgrade(port, '/signalr/sonarr/messages')).toEqual({
    status: 404,
    closed: true,
  });
  expect(up.seen.url).toBeUndefined();
});

test('mismatched Origin -> 403; X-Forwarded-Host is honoured', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  const bad = await rawUpgrade(port, '/signalr/radarr/messages?id=1', {
    Origin: 'http://evil.example',
  });
  expect(bad.status).toBe(403);
  const fwd = await open(`ws://127.0.0.1:${port}/signalr/radarr/messages?id=1`, {
    headers: { Origin: 'https://arr.example.com', 'X-Forwarded-Host': 'arr.example.com' },
  });
  expect(fwd.readyState).toBe(WebSocket.OPEN);
});

test('upstream connect failure -> 502', async () => {
  const dead = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((r) => dead.once('listening', () => r()));
  const deadPort = (dead.address() as AddressInfo).port;
  await new Promise<void>((r) => dead.close(() => r()));
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${deadPort}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  expect(await rawUpgrade(port, '/signalr/radarr/messages?id=1')).toEqual({
    status: 502,
    closed: true,
  });
});

test('upgrades for other paths are left alone', async () => {
  const config = noneCfg({});
  const port = await startProxy(config);
  let handled = false;
  server!.on('upgrade', (_req, socket) => {
    handled = true;
    socket.destroy();
  });
  await rawUpgrade(port, '/other');
  expect(handled).toBe(true);
});

test('negotiate POST is proxied with X-Api-Key (session required in password mode)', async () => {
  httpUps = await startFakeUpstream(() => Response.json({ connectionId: 'c1' }));
  const config = passwordCfg({
    radarr: { name: 'radarr', url: `${httpUps.url}/r`, apiKey: KEY },
  });
  const port = await startProxy(config);
  const url = `http://127.0.0.1:${port}/signalr/radarr/messages/negotiate?negotiateVersion=1&access_token=evil&apikey=evil2`;

  const denied = await fetch(url, { method: 'POST' });
  expect(denied.status).toBe(401);
  expect(httpUps.requests).toHaveLength(0);

  const cookie = await loginCookie(config);
  const res = await fetch(url, { method: 'POST', headers: { cookie } });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ connectionId: 'c1' });
  const req = httpUps.requests[0]!;
  const u = new URL(req.url);
  expect(u.pathname).toBe('/r/signalr/messages/negotiate');
  expect(u.searchParams.get('negotiateVersion')).toBe('1');
  expect(u.searchParams.has('access_token')).toBe(false);
  expect(u.searchParams.has('apikey')).toBe(false);
  expect(req.method).toBe('POST');
  expect(req.headers.get('x-api-key')).toBe(KEY);
  expect(req.headers.get('cookie')).toBeNull();
});

test('malformed handshake is rejected before the upstream is dialled', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  let dialled = false;
  upstreamWss!.on('connection', () => (dialled = true));
  expect(
    await rawUpgrade(port, '/signalr/radarr/messages?id=1', { 'Sec-WebSocket-Key': undefined }),
  ).toEqual({ status: 400, closed: true });
  expect(
    await rawUpgrade(port, '/signalr/radarr/messages?id=1', { 'Sec-WebSocket-Version': '7' }),
  ).toEqual({ status: 400, closed: true });
  expect(await rawUpgrade(port, '/signalr/radarr/messages?id=1', {}, 'POST')).toEqual({
    status: 405,
    closed: true,
  });
  await new Promise((r) => setTimeout(r, 50));
  expect(dialled).toBe(false);
});

test('upstream is terminated when the client hand-off fails after it opened', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const port = await startProxy(config);
  // Bad Sec-WebSocket-Protocol passes our pre-checks but ws rejects it (400).
  const upClosed = new Promise<void>((r) =>
    upstreamWss!.once('connection', (ws) => ws.once('close', () => r())),
  );
  const res = await rawUpgrade(port, '/signalr/radarr/messages?id=1', {
    'Sec-WebSocket-Protocol': 'bad protocol,,',
  });
  expect(res.status).toBe(400);
  await upClosed;
});

test('negotiate: upstream 401 → 502 upstream_unauthorized, never a 401', async () => {
  httpUps = await startFakeUpstream(() => new Response('Unauthorized', { status: 401 }));
  const config = noneCfg({ sonarr: { name: 'sonarr', url: httpUps.url, apiKey: KEY } });
  const r = await createApp(config).request('/signalr/sonarr/messages/negotiate', {
    method: 'POST',
  });
  expect(r.status).toBe(502);
  expect(await r.json()).toEqual({ error: 'upstream_unauthorized', service: 'sonarr' });
});

test('BASE_PATH=/arrtemis: negotiate proxied under the prefix; the bare path is 404', async () => {
  httpUps = await startFakeUpstream(() => Response.json({ connectionId: 'c1' }));
  const config = noneCfg(
    { radarr: { name: 'radarr', url: httpUps.url, apiKey: KEY } },
    '/arrtemis',
  );
  const app = createApp(config);
  const r = await app.request('/arrtemis/signalr/radarr/messages/negotiate?negotiateVersion=1', {
    method: 'POST',
  });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ connectionId: 'c1' });
  expect(new URL(httpUps.requests[0]!.url).pathname).toBe('/signalr/messages/negotiate');
  const bare = await app.request('/signalr/radarr/messages/negotiate', { method: 'POST' });
  expect(bare.status).toBe(404);
  expect(httpUps.requests).toHaveLength(1);
});

test('BASE_PATH=/arrtemis: websocket upgrade under the prefix connects', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg(
    { radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY } },
    '/arrtemis',
  );
  const port = await startProxy(config);
  const ws = await open(`ws://127.0.0.1:${port}/arrtemis/signalr/radarr/messages?id=1`);
  expect(ws.readyState).toBe(WebSocket.OPEN);
  expect(new URL(up.seen.url!, 'http://x').pathname).toBe('/signalr/messages');
});

test('rejectOthers: upgrades outside {base}/signalr/ get 404 and the socket is destroyed', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg(
    { radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY } },
    '/arrtemis',
  );
  const app = createApp(config);
  server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
  await new Promise<void>((r) => server!.once('listening', () => r()));
  attachSignalrProxy(server, config, { rejectOthers: true });
  const port = (server.address() as AddressInfo).port;
  expect(await rawUpgrade(port, '/other')).toEqual({ status: 404, closed: true });
  expect(await rawUpgrade(port, '/signalr/radarr/messages?id=1')).toEqual({
    status: 404,
    closed: true,
  });
  expect(up.seen.url).toBeUndefined();
});

test('close() terminates proxied websocket clients', async () => {
  const up = await startUpstreamWs();
  const config = noneCfg({
    radarr: { name: 'radarr', url: `http://127.0.0.1:${up.port}`, apiKey: KEY },
  });
  const app = createApp(config);
  server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }) as Server;
  await new Promise<void>((r) => server!.once('listening', () => r()));
  const proxy = attachSignalrProxy(server, config);
  const port = (server.address() as AddressInfo).port;
  const ws = await open(`ws://127.0.0.1:${port}/signalr/radarr/messages?id=1`);
  const upClosed = new Promise<void>((r) => up.seen.ws!.once('close', () => r()));
  const closed = new Promise<void>((r) => ws.once('close', () => r()));
  proxy.close();
  await closed;
  await upClosed;
});
