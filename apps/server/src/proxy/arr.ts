import { Hono } from 'hono';
import type { AppEnv } from '../app.js';
import type { ArrService } from '../config.js';
import { PROXY_BODY_LIMIT, limitBody } from '../limits.js';
import {
  PROXY_SECURITY_HEADERS,
  REDACTED,
  isScrubbable,
  scrubStream,
  scrubText,
  secretNeedles,
} from './scrub.js';

export { REDACTED } from './scrub.js';

export const UPSTREAM_TIMEOUT_MS = 30_000;
export const MEDIA_COVER_CACHE_CONTROL = 'public, max-age=604800';

const SERVICES = ['radarr', 'sonarr', 'prowlarr'] as const;

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);
const isHopByHop = (name: string) => HOP_BY_HOP.has(name) || name.startsWith('proxy-');

const REQUEST_STRIP = new Set([
  'cookie',
  'authorization',
  'host',
  'origin',
  'referer',
  'x-api-key',
  'accept-encoding',
]);

/** Browser headers that are safe to forward; credentials and routing headers are dropped. */
export function forwardableHeaders(incoming: Headers): Headers {
  const out = new Headers();
  incoming.forEach((value, name) => {
    const n = name.toLowerCase();
    if (REQUEST_STRIP.has(n) || isHopByHop(n) || n.startsWith('x-forwarded-')) return;
    out.set(name, value);
  });
  return out;
}

export function buildUpstreamHeaders(incoming: Headers, apiKey: string): Headers {
  const out = forwardableHeaders(incoming);
  out.set('x-api-key', apiKey);
  return out;
}

/**
 * Splits the proxied path out of the request URL and rejects `..` traversal.
 * Returns the raw (still-encoded) rest plus the URL, or an error status.
 */
export function parseProxyPath(
  requestUrl: string,
  prefix: string,
): { rest: string; decoded: string; search: string } | { status: 400 | 404; error: string } {
  const url = new URL(requestUrl);
  if (!url.pathname.startsWith(prefix)) return { status: 404, error: 'not_found' };
  const rest = url.pathname.slice(prefix.length);
  let decoded: string;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return { status: 400, error: 'bad_request' };
  }
  if (decoded.split(/[/\\]/).includes('..')) return { status: 400, error: 'bad_request' };
  return { rest, decoded, search: url.search };
}

export type TimedResult =
  { res: Response } | { error: 'upstream_timeout' | 'upstream_unreachable' };

/**
 * Runs an upstream call with a header-only timeout (cleared once `fn` resolves)
 * and aborts it if the client goes away.
 */
export async function withHeaderTimeout(
  timeoutMs: number,
  clientSignal: AbortSignal,
  fn: (signal: AbortSignal) => Promise<Response>,
): Promise<TimedResult> {
  const timeoutCtl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutCtl.abort();
  }, timeoutMs);
  try {
    const res = await fn(AbortSignal.any([timeoutCtl.signal, clientSignal]));
    return { res };
  } catch {
    return { error: timedOut ? 'upstream_timeout' : 'upstream_unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export const timedErrorStatus = (e: 'upstream_timeout' | 'upstream_unreachable') =>
  e === 'upstream_timeout' ? 504 : 502;

/**
 * Response headers safe to hand to the browser: no cookies or hop-by-hop headers, any secret
 * scrubbed out of the values, and the proxy security headers set.
 */
export function buildResponseHeaders(upstream: Headers, secret: string): Headers {
  const out = new Headers();
  const needles = secretNeedles([secret]);
  // fetch has already decoded the body, so encoding/length no longer describe it.
  const decoded = upstream.has('content-encoding');
  upstream.forEach((value, name) => {
    const n = name.toLowerCase();
    if (n === 'set-cookie' || isHopByHop(n)) return;
    if (n === 'content-encoding' || (decoded && n === 'content-length')) return;
    // Purely numeric values (content-length, counts) can't carry a secret worth hiding, and
    // scrubbing them corrupts the response when a short numeric password collides.
    out.set(name, /^\d+$/.test(value) ? value : scrubText(value, needles));
  });
  for (const [k, v] of Object.entries(PROXY_SECURITY_HEADERS)) out.set(k, v);
  return out;
}

/**
 * The browser-facing response for an upstream one. Text bodies are streamed through a scrubber
 * that replaces `secret`; binary bodies (images etc.) stream untouched.
 */
export function proxiedResponse(
  upstream: Response,
  secret: string,
  headers = buildResponseHeaders(upstream.headers, secret),
): Response {
  let body = upstream.body;
  if (body && secret && isScrubbable(upstream.headers.get('content-type'))) {
    body = scrubStream(body, secretNeedles([secret]));
    headers.delete('content-length');
  }
  return new Response(body, { status: upstream.status, headers });
}

/** Maps an upstream 401 (rejected credentials) so the SPA never mistakes it for its own. */
export async function upstreamUnauthorized(upstream: Response, service: string) {
  await upstream.body?.cancel();
  return Response.json(
    { error: 'upstream_unauthorized', service },
    { status: 502, headers: PROXY_SECURITY_HEADERS },
  );
}

/**
 * True if `rest` (raw) and `decoded` both start with one of `prefixes`, case-insensitively.
 * Checking the raw form too stops `api%2Fv3/...` from reaching a different upstream route.
 */
export function isAllowedPath(rest: string, decoded: string, prefixes: readonly string[]) {
  const ok = (p: string) => prefixes.some((pre) => p.toLowerCase().startsWith(pre));
  return ok(rest) && ok(decoded);
}

/** Upstream path prefixes the *arr proxy forwards; everything else (UI, initialize.json) 404s. */
const ARR_ALLOWED: Record<(typeof SERVICES)[number], readonly string[]> = {
  radarr: ['api/v3/', 'mediacover/'],
  sonarr: ['api/v3/', 'mediacover/'],
  prowlarr: ['api/v1/', 'mediacover/'],
};

/** Drops any `apikey` query parameter (case-insensitive), keeping the rest byte-for-byte. */
export function stripApiKeyParam(search: string): string {
  if (!search.startsWith('?')) return '';
  const kept = search
    .slice(1)
    .split('&')
    .filter((pair) => {
      if (pair === '') return false;
      const raw = pair.split('=')[0] ?? '';
      let key = raw;
      try {
        key = decodeURIComponent(raw.replace(/\+/g, ' '));
      } catch {
        // keep raw key
      }
      return key.toLowerCase() !== 'apikey';
    });
  return kept.length ? `?${kept.join('&')}` : '';
}

const CONFIG_HOST_PATH = {
  radarr: /^api\/v3\/config\/host(\/\d+)?$/,
  sonarr: /^api\/v3\/config\/host(\/\d+)?$/,
  prowlarr: /^api\/v1\/config\/host(\/\d+)?$/,
} as const;

function parseObject(text: string): Record<string, unknown> | undefined {
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Maps every top-level property named apikey (any case). */
function mapApiKey(
  obj: Record<string, unknown>,
  fn: (v: unknown) => unknown,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k, k.toLowerCase() === 'apikey' ? fn(v) : v]),
  );
}

export interface ArrProxyOptions {
  timeoutMs?: number;
}

export function arrRoutes(opts: ArrProxyOptions = {}): Hono<AppEnv> {
  const timeoutMs = opts.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const app = new Hono<AppEnv>();

  const route = `/:service{${SERVICES.join('|')}}/*`;
  app.use(route, limitBody(PROXY_BODY_LIMIT));
  app.all(route, async (c) => {
    const config = c.get('config');
    const name = c.req.param('service') as (typeof SERVICES)[number];
    const service = config.services[name] as ArrService | undefined;
    if (!service) return c.json({ error: 'service_not_configured' }, 404);

    const url = new URL(c.req.url);
    const parsed = parseProxyPath(c.req.url, `${config.basePath}/api/${name}/`);
    if ('error' in parsed) return c.json({ error: parsed.error }, parsed.status);
    const { rest, decoded } = parsed;
    if (!isAllowedPath(rest, decoded, ARR_ALLOWED[name])) {
      return c.json({ error: 'not_found' }, 404);
    }

    const target = `${service.url}/${rest}${stripApiKeyParam(url.search)}`;
    const headers = buildUpstreamHeaders(c.req.raw.headers, service.apiKey);
    const hasBody = !['GET', 'HEAD'].includes(c.req.method) && c.req.raw.body !== null;

    const isConfigHost = CONFIG_HOST_PATH[name].test(
      decoded.toLowerCase().replace(/\/+/g, '/').replace(/\/+$/, ''),
    );

    // Buffered so the redacted placeholder can be swapped for the real key.
    let putBody: string | undefined;
    if (isConfigHost && c.req.method === 'PUT') {
      putBody = await c.req.text();
      const obj = parseObject(putBody);
      if (obj && Object.values(obj).includes(REDACTED)) {
        putBody = JSON.stringify(mapApiKey(obj, (v) => (v === REDACTED ? service.apiKey : v)));
      }
      headers.delete('content-length');
    }

    const result = await withHeaderTimeout(timeoutMs, c.req.raw.signal, (signal) => {
      const init: RequestInit & { duplex?: 'half' } = {
        method: c.req.method,
        headers,
        redirect: 'manual',
        signal,
      };
      if (putBody !== undefined) {
        init.body = putBody;
      } else if (hasBody) {
        init.body = c.req.raw.body;
        init.duplex = 'half';
      }
      return c.get('upstreamFetch')(target, init);
    });
    if ('error' in result) return c.json({ error: result.error }, timedErrorStatus(result.error));
    const upstream = result.res;
    if (upstream.status === 401) return upstreamUnauthorized(upstream, name);

    const resHeaders = buildResponseHeaders(upstream.headers, service.apiKey);
    if (rest.split('/')[0] === 'MediaCover' && upstream.status >= 200 && upstream.status < 300) {
      resHeaders.set('cache-control', MEDIA_COVER_CACHE_CONTROL);
    }
    if (isConfigHost && upstream.ok) {
      const text = await upstream.text();
      const obj = parseObject(text);
      resHeaders.delete('content-length');
      const body = obj ? JSON.stringify(mapApiKey(obj, () => REDACTED)) : text;
      return new Response(scrubText(body, secretNeedles([service.apiKey])), {
        status: upstream.status,
        headers: resHeaders,
      });
    }
    return proxiedResponse(upstream, service.apiKey, resHeaders);
  });

  return app;
}
