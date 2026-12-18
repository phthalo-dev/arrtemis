import { Hono } from 'hono';
import type { AppEnv } from '../app.js';
import type { ArrService } from '../config.js';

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

export function buildUpstreamHeaders(incoming: Headers, apiKey: string): Headers {
  const out = new Headers();
  incoming.forEach((value, name) => {
    const n = name.toLowerCase();
    if (REQUEST_STRIP.has(n) || isHopByHop(n) || n.startsWith('x-forwarded-')) return;
    out.set(name, value);
  });
  out.set('x-api-key', apiKey);
  return out;
}

export function buildResponseHeaders(upstream: Headers, apiKey: string): Headers {
  const out = new Headers();
  // fetch has already decoded the body, so encoding/length no longer describe it.
  const decoded = upstream.has('content-encoding');
  upstream.forEach((value, name) => {
    const n = name.toLowerCase();
    if (n === 'set-cookie' || isHopByHop(n)) return;
    if (n === 'content-encoding' || (decoded && n === 'content-length')) return;
    if (apiKey && value.includes(apiKey)) return;
    out.set(name, value);
  });
  return out;
}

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

export const REDACTED = '********';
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

  app.all(`/:service{${SERVICES.join('|')}}/*`, async (c) => {
    const config = c.get('config');
    const name = c.req.param('service') as (typeof SERVICES)[number];
    const service = config.services[name] as ArrService | undefined;
    if (!service) return c.json({ error: 'service_not_configured' }, 404);

    const url = new URL(c.req.url);
    const prefix = `${config.basePath}/api/${name}/`;
    if (!url.pathname.startsWith(prefix)) return c.json({ error: 'not_found' }, 404);
    const rest = url.pathname.slice(prefix.length);
    let decoded = rest;
    try {
      decoded = decodeURIComponent(rest);
    } catch {
      return c.json({ error: 'bad_request' }, 400);
    }
    if (decoded.split(/[/\\]/).includes('..')) return c.json({ error: 'bad_request' }, 400);

    const target = `${service.url}/${rest}${stripApiKeyParam(url.search)}`;
    const headers = buildUpstreamHeaders(c.req.raw.headers, service.apiKey);
    const hasBody = !['GET', 'HEAD'].includes(c.req.method) && c.req.raw.body !== null;

    const isConfigHost = CONFIG_HOST_PATH[name].test(
      decoded.toLowerCase().replace(/\/+/g, '/').replace(/\/+$/, ''),
    );

    // The timeout only covers waiting for response headers; the client signal
    // aborts the upstream request if the browser goes away.
    const timeoutCtl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      timeoutCtl.abort();
    }, timeoutMs);

    let upstream: Response;
    try {
      const init: RequestInit & { duplex?: 'half' } = {
        method: c.req.method,
        headers,
        redirect: 'manual',
        signal: AbortSignal.any([timeoutCtl.signal, c.req.raw.signal]),
      };
      if (isConfigHost && c.req.method === 'PUT') {
        // Buffered so the redacted placeholder can be swapped for the real key.
        let text = await c.req.text();
        const obj = parseObject(text);
        if (obj && Object.values(obj).includes(REDACTED)) {
          text = JSON.stringify(mapApiKey(obj, (v) => (v === REDACTED ? service.apiKey : v)));
        }
        headers.delete('content-length');
        init.body = text;
      } else if (hasBody) {
        init.body = c.req.raw.body;
        init.duplex = 'half';
      }
      upstream = await c.get('upstreamFetch')(target, init);
      clearTimeout(timer);
    } catch {
      clearTimeout(timer);
      return timedOut
        ? c.json({ error: 'upstream_timeout' }, 504)
        : c.json({ error: 'upstream_unreachable' }, 502);
    }

    const resHeaders = buildResponseHeaders(upstream.headers, service.apiKey);
    if (rest.split('/')[0] === 'MediaCover' && upstream.status >= 200 && upstream.status < 300) {
      resHeaders.set('cache-control', MEDIA_COVER_CACHE_CONTROL);
    }
    if (isConfigHost && upstream.ok) {
      const text = await upstream.text();
      const obj = parseObject(text);
      resHeaders.delete('content-length');
      const body = obj ? JSON.stringify(mapApiKey(obj, () => REDACTED)) : text;
      return new Response(body, { status: upstream.status, headers: resHeaders });
    }
    return new Response(upstream.body, { status: upstream.status, headers: resHeaders });
  });

  return app;
}
