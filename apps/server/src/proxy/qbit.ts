import { Hono } from 'hono';
import type { AppEnv } from '../app.js';
import type { QbitService } from '../config.js';
import { PROXY_BODY_LIMIT, limitBody } from '../limits.js';
import {
  UPSTREAM_TIMEOUT_MS,
  forwardableHeaders,
  isAllowedPath,
  parseProxyPath,
  buildResponseHeaders,
  proxiedResponse,
  timedErrorStatus,
  upstreamUnauthorized,
  withHeaderTimeout,
} from './arr.js';

export class QbitAuthError extends Error {
  constructor() {
    super('qBittorrent login failed');
    this.name = 'QbitAuthError';
  }
}

const isSidCookie = (name: string) => name === 'SID' || name.startsWith('QBT_SID');

/** How long a failed login is remembered; qBittorrent bans IPs after repeated failures. */
export const LOGIN_BACKOFF_MS = 30_000;

/**
 * Manages one qBittorrent web-UI session: lazy login, shared in-flight login, one retry on 403.
 * A failed login (rejected credentials or a network error) is cached for `LOGIN_BACKOFF_MS`;
 * meanwhile every login attempt fails fast with the same error without contacting qBittorrent.
 */
export class QbitSession {
  private cookie: string | undefined;
  private loginInFlight: Promise<string> | undefined;
  private failure: { at: number; error: unknown } | undefined;
  private readonly origin: string;

  constructor(
    private readonly svc: QbitService,
    private readonly fetchImpl: typeof fetch,
    private readonly loginTimeoutMs = UPSTREAM_TIMEOUT_MS,
    private readonly now: () => number = Date.now,
  ) {
    this.origin = new URL(svc.url).origin;
  }

  private login(): Promise<string> {
    if (this.failure && this.now() - this.failure.at < LOGIN_BACKOFF_MS) {
      return Promise.reject(this.failure.error);
    }
    this.loginInFlight ??= this.doLogin()
      .then(
        (cookie) => {
          this.failure = undefined;
          return cookie;
        },
        (error: unknown) => {
          this.failure = { at: this.now(), error };
          throw error;
        },
      )
      .finally(() => {
        this.loginInFlight = undefined;
      });
    return this.loginInFlight;
  }

  private async doLogin(): Promise<string> {
    const res = await this.fetchImpl(`${this.svc.url}/api/v2/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        referer: this.origin,
        origin: this.origin,
      },
      body: new URLSearchParams({
        username: this.svc.username,
        password: this.svc.password,
      }).toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(this.loginTimeoutMs),
    });
    const body = (await res.text()).trim();
    // qBittorrent <=5.0 answers 200 "Ok."; 5.x answers 204 with an empty body.
    if (res.status < 200 || res.status > 299 || body === 'Fails.') throw new QbitAuthError();
    for (const sc of res.headers.getSetCookie()) {
      const pair = sc.split(';')[0] ?? '';
      const eq = pair.indexOf('=');
      if (eq > 0 && isSidCookie(pair.slice(0, eq).trim())) {
        this.cookie = pair.trim();
        return this.cookie;
      }
    }
    throw new QbitAuthError();
  }

  private async send(cookie: string, path: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('cookie', cookie);
    headers.set('referer', this.origin);
    headers.set('origin', this.origin);
    return this.fetchImpl(`${this.svc.url}/${path}`, { ...init, headers, redirect: 'manual' });
  }

  /** `init.body` must be replayable (string / buffer), since a 403 triggers one retry. */
  async request(path: string, init: RequestInit): Promise<Response> {
    const used = this.cookie ?? (await this.login());
    const res = await this.send(used, path, init);
    if (res.status !== 403) return res;
    await res.body?.cancel();
    if (this.cookie === used) this.cookie = undefined;
    const fresh = this.cookie ?? (await this.login());
    return this.send(fresh, path, init);
  }
}

/**
 * The Web API is proxied, except `auth/*`: arrtemis owns the qBittorrent session, and a browser
 * driving login would burn the upstream's failed-login budget (IP ban).
 */
function isProxiedQbitPath(rest: string, decoded: string): boolean {
  if (!isAllowedPath(rest, decoded, ['api/v2/'])) return false;
  const isAuth = (p: string) => /^api\/v2\/+auth(\/|$)/i.test(p);
  return !isAuth(rest) && !isAuth(decoded);
}

export interface QbitProxyOptions {
  timeoutMs?: number;
  /** Shared session provider; defaults to a lazily created private session. */
  getSession?: () => QbitSession | undefined;
}

export function qbitRoutes(opts: QbitProxyOptions = {}): Hono<AppEnv> {
  const timeoutMs = opts.timeoutMs ?? UPSTREAM_TIMEOUT_MS;
  const app = new Hono<AppEnv>();
  let session: QbitSession | undefined;

  app.use('/qbittorrent/*', limitBody(PROXY_BODY_LIMIT));
  app.all('/qbittorrent/*', async (c) => {
    const config = c.get('config');
    const service = config.services.qbittorrent as QbitService | undefined;
    if (!service) return c.json({ error: 'service_not_configured' }, 404);

    const parsed = parseProxyPath(c.req.url, `${config.basePath}/api/qbittorrent/`);
    if ('error' in parsed) return c.json({ error: parsed.error }, parsed.status);
    if (!isProxiedQbitPath(parsed.rest, parsed.decoded)) {
      return c.json({ error: 'not_found' }, 404);
    }

    const qbit =
      opts.getSession?.() ??
      (session ??= new QbitSession(service, c.get('upstreamFetch'), timeoutMs, c.get('now')));

    const headers = forwardableHeaders(c.req.raw.headers);
    const hasBody = !['GET', 'HEAD'].includes(c.req.method);
    // Buffered so the request can be replayed after a 403 re-login.
    const body = hasBody ? await c.req.arrayBuffer() : undefined;
    if (hasBody) headers.delete('content-length');

    let authFailed = false;
    const result = await withHeaderTimeout(timeoutMs, c.req.raw.signal, async (signal) => {
      try {
        return await qbit.request(`${parsed.rest}${parsed.search}`, {
          method: c.req.method,
          headers,
          body,
          signal,
        });
      } catch (e) {
        if (e instanceof QbitAuthError) authFailed = true;
        throw e;
      }
    });
    if (authFailed) return c.json({ error: 'upstream_auth_failed' }, 502);
    if ('error' in result) return c.json({ error: result.error }, timedErrorStatus(result.error));

    if (result.res.status === 401) return upstreamUnauthorized(result.res, 'qbittorrent');
    // Headers only: qBittorrent's Web API never returns the WebUI password, and scrubbing bodies
    // corrupts JSON when a short password collides with ordinary data (e.g. "123456" in a size).
    return proxiedResponse(
      result.res,
      '',
      buildResponseHeaders(result.res.headers, service.password),
    );
  });

  return app;
}
