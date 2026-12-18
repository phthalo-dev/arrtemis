import { Hono } from 'hono';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { AppEnv } from '../app.js';
import { addressedHost, originMatchesHost } from '../auth/origin.js';
import { verifySessionCookie } from '../auth/session.js';
import type { ArrService, Config } from '../config.js';
import { PROXY_BODY_LIMIT, limitBody } from '../limits.js';
import {
  buildUpstreamHeaders,
  parseProxyPath,
  proxiedResponse,
  timedErrorStatus,
  UPSTREAM_TIMEOUT_MS,
  upstreamUnauthorized,
  withHeaderTimeout,
} from './arr.js';

const SERVICES = ['radarr', 'sonarr', 'prowlarr'] as const;
type SignalrService = (typeof SERVICES)[number];
const isService = (s: string | undefined): s is SignalrService =>
  s !== undefined && (SERVICES as readonly string[]).includes(s);

const STRIPPED_PARAMS = new Set(['access_token', 'apikey']);

function paramName(pair: string): string {
  const raw = pair.split('=')[0] ?? '';
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' ')).toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

/** Query pairs (no leading `?`) minus `access_token`/`apikey`, byte-for-byte. */
function filteredPairs(search: string): string[] {
  if (!search.startsWith('?')) return [];
  return search
    .slice(1)
    .split('&')
    .filter((pair) => pair !== '' && !STRIPPED_PARAMS.has(paramName(pair)));
}

/** HTTP side: SignalR negotiate (and any other plain request) under `/signalr/<svc>/*`. */
export function signalrHttpRoutes(opts: { timeoutMs?: number } = {}): Hono<AppEnv> {
  const timeoutMs = opts.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const app = new Hono<AppEnv>();

  const route = `/signalr/:service{${SERVICES.join('|')}}/*`;
  app.use(route, limitBody(PROXY_BODY_LIMIT));
  app.all(route, async (c) => {
    const config = c.get('config');
    const name = c.req.param('service') as SignalrService;
    const service = config.services[name] as ArrService | undefined;
    if (!service) return c.json({ error: 'service_not_configured' }, 404);

    const parsed = parseProxyPath(c.req.url, `${config.basePath}/signalr/${name}/`);
    if ('error' in parsed) return c.json({ error: parsed.error }, parsed.status);
    const pairs = filteredPairs(new URL(c.req.url).search);
    const target = `${service.url}/signalr/${parsed.rest}${pairs.length ? `?${pairs.join('&')}` : ''}`;

    const headers = buildUpstreamHeaders(c.req.raw.headers, service.apiKey);
    const hasBody = !['GET', 'HEAD'].includes(c.req.method) && c.req.raw.body !== null;
    const result = await withHeaderTimeout(timeoutMs, c.req.raw.signal, (signal) => {
      const init: RequestInit & { duplex?: 'half' } = {
        method: c.req.method,
        headers,
        redirect: 'manual',
        signal,
      };
      if (hasBody) {
        init.body = c.req.raw.body;
        init.duplex = 'half';
      }
      return c.get('upstreamFetch')(target, init);
    });
    if ('error' in result) return c.json({ error: result.error }, timedErrorStatus(result.error));
    if (result.res.status === 401) return upstreamUnauthorized(result.res, name);
    return proxiedResponse(result.res, service.apiKey);
  });

  return app;
}

const STATUS_TEXT: Record<number, string> = {
  401: 'Unauthorized',
  403: 'Forbidden',
  400: 'Bad Request',
  404: 'Not Found',
  405: 'Method Not Allowed',
  502: 'Bad Gateway',
};

function reject(socket: Duplex, status: number): void {
  if (socket.writable) {
    socket.write(
      `HTTP/1.1 ${status} ${STATUS_TEXT[status] ?? 'Error'}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
  }
  socket.destroy();
}

/** Close codes `ws` will accept when sending a close frame. */
function isSendableCloseCode(code: number): boolean {
  return (
    (code >= 1000 && code <= 1003) ||
    (code >= 1007 && code <= 1014) ||
    (code >= 3000 && code <= 4999)
  );
}

function closeWith(ws: WebSocket, code: number, reason: Buffer): void {
  if (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) return;
  if (ws.readyState === WebSocket.CONNECTING) {
    ws.terminate();
    return;
  }
  if (isSendableCloseCode(code)) ws.close(code, reason.length <= 123 ? reason : undefined);
  else ws.close(1011);
}

const relay = (to: WebSocket) => (data: RawData, isBinary: boolean) => {
  if (to.readyState === WebSocket.OPEN) to.send(data, { binary: isBinary });
};

function toWsUrl(service: ArrService, pairs: string[]): string {
  const u = new URL(`${service.url}/signalr/messages`);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  const query = [...pairs, `access_token=${encodeURIComponent(service.apiKey)}`];
  u.search = `?${query.join('&')}`;
  return u.toString();
}

export interface SignalrProxy {
  /** Terminates every proxied websocket (their upstream sockets close with them). */
  close(): void;
}

export interface SignalrProxyOptions {
  /** Answer 404 to upgrades outside `{base}/signalr/` instead of leaving them to other handlers. */
  rejectOthers?: boolean;
}

export function attachSignalrProxy(
  server: Server,
  config: Config,
  opts: SignalrProxyOptions = {},
): SignalrProxy {
  const prefix = `${config.basePath}/signalr/`;
  const wss = new WebSocketServer({ noServer: true });

  const handle = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const url = new URL(req.url ?? '/', 'http://placeholder');
    if (!url.pathname.startsWith(prefix)) {
      if (!opts.rejectOthers) return; // not ours: leave for other handlers
      socket.on('error', () => socket.destroy());
      return reject(socket, 404);
    }
    socket.on('error', () => socket.destroy());

    if (!verifySessionCookie(req.headers.cookie, config, Date.now())) return reject(socket, 401);

    const origin = req.headers.origin;
    if (origin !== undefined) {
      const fwd = req.headers['x-forwarded-host'];
      const expected = addressedHost(Array.isArray(fwd) ? fwd[0] : fwd, req.headers.host);
      if (expected === undefined || !originMatchesHost(origin, expected))
        return reject(socket, 403);
    }

    const [name, last, ...extra] = url.pathname.slice(prefix.length).split('/');
    const service = isService(name) ? (config.services[name] as ArrService | undefined) : undefined;
    if (!service || last !== 'messages' || extra.length > 0) return reject(socket, 404);

    // Same checks ws runs in handleUpgrade, done before dialling the upstream.
    if (req.method !== 'GET') return reject(socket, 405);
    if (req.headers.upgrade?.toLowerCase() !== 'websocket') return reject(socket, 400);
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string' || !/^[+/0-9A-Za-z]{22}==$/.test(key)) return reject(socket, 400);
    const version = req.headers['sec-websocket-version'];
    if (version !== '13' && version !== '8') return reject(socket, 400);

    const upstream = new WebSocket(toWsUrl(service, filteredPairs(url.search)), {
      handshakeTimeout: 10_000,
      followRedirects: false,
    });

    let settled = false;
    const abandon = () => {
      if (!settled) {
        settled = true;
        upstream.terminate();
      }
    };
    socket.once('close', abandon);

    upstream.once('unexpected-response', () => {
      if (settled) return;
      settled = true;
      upstream.terminate();
      reject(socket, 502);
    });
    upstream.once('error', () => {
      if (settled) return;
      settled = true;
      reject(socket, 502);
    });
    upstream.once('open', () => {
      if (settled) return;
      settled = true;
      socket.off('close', abandon);
      upstream.removeAllListeners('error');
      upstream.removeAllListeners('unexpected-response');
      // Never let an upstream error escape, even before the client is wired.
      upstream.on('error', () => upstream.terminate());

      let wired = false;
      wss.handleUpgrade(req, socket, head, (client) => {
        wired = true;
        const onClientMessage = relay(upstream);
        const onUpstreamMessage = relay(client);
        client.on('message', onClientMessage);
        upstream.on('message', onUpstreamMessage);
        const finish = () => {
          client.off('message', onClientMessage);
          upstream.off('message', onUpstreamMessage);
        };
        client.on('close', (code, reason) => {
          finish();
          closeWith(upstream, code, reason);
        });
        upstream.on('close', (code, reason) => {
          finish();
          closeWith(client, code, reason);
        });
        client.on('error', () => client.terminate());
      });
      if (!wired) {
        upstream.terminate();
        socket.destroy();
      }
    });
  };

  server.on('upgrade', handle);
  return {
    close: () => {
      for (const client of wss.clients) client.terminate();
      wss.close();
    },
  };
}
