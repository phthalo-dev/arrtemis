import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { originCheck } from './auth/origin.js';
import { authRoutes, sessionHandler } from './auth/routes.js';
import { requireSession } from './auth/session.js';
import { arrRoutes } from './proxy/arr.js';
import { QbitSession, qbitRoutes } from './proxy/qbit.js';
import { staticRoutes } from './static.js';
import { servicesRoutes } from './services.js';
import { signalrHttpRoutes } from './proxy/signalr.js';
import type { Config, QbitService } from './config.js';

export interface AppDeps {
  /** Overrides the 30 s *arr proxy upstream timeout (tests). */
  upstreamTimeoutMs?: number;
  /** Overrides the 5 s service-status probe timeout (tests). */
  probeTimeoutMs?: number;
  upstreamFetch?: typeof fetch;
  now?: () => number;
}

export interface AppEnv {
  Variables: {
    config: Config;
    now: () => number;
    upstreamFetch: typeof fetch;
  };
}

/** Paths under `/api` reachable without a session (relative to the base path). */
const isPublicApiPath = (path: string) => path === '/api/session' || path.startsWith('/api/auth/');

export function createApp(config: Config, deps: AppDeps = {}): Hono<AppEnv> {
  const now = deps.now ?? Date.now;
  const upstreamFetch = deps.upstreamFetch ?? fetch;
  const base = config.basePath;

  // One qBittorrent session per app instance, shared by the proxy and the status probe.
  let qbitSession: QbitSession | undefined;
  const getQbitSession = (): QbitSession | undefined => {
    const svc = config.services.qbittorrent as QbitService | undefined;
    if (!svc) return undefined;
    qbitSession ??= new QbitSession(svc, upstreamFetch, deps.upstreamTimeoutMs, now);
    return qbitSession;
  };

  const app = new Hono<AppEnv>();
  app.use('*', async (c, next) => {
    c.set('config', config);
    c.set('now', now);
    c.set('upstreamFetch', upstreamFetch);
    await next();
  });
  app.use('*', originCheck);

  const api = new Hono<AppEnv>();
  api.use('/api/*', (c, next) =>
    isPublicApiPath(c.req.path.slice(base.length)) ? next() : requireSession(c, next),
  );
  api.route('/api/auth', authRoutes());
  api.get('/api/session', sessionHandler);
  api.route('/api', servicesRoutes({ getQbitSession, probeTimeoutMs: deps.probeTimeoutMs }));
  api.route('/api', arrRoutes({ timeoutMs: deps.upstreamTimeoutMs }));
  api.route('/api', qbitRoutes({ timeoutMs: deps.upstreamTimeoutMs, getSession: getQbitSession }));
  // Later route groups mount here, e.g. api.route('/api/radarr', radarrRoutes()).

  // SignalR negotiate (HTTP); the websocket upgrade is handled by attachSignalrProxy.
  const signalr = new Hono<AppEnv>();
  signalr.use('/signalr/*', requireSession);
  signalr.route('/', signalrHttpRoutes({ timeoutMs: deps.upstreamTimeoutMs }));

  // Under /api and /signalr every miss and failure is JSON; nothing ever includes a stack trace.
  const isApiPath = (path: string) =>
    path.startsWith(base) && /^\/(api|signalr)(\/|$)/.test(path.slice(base.length));
  app.notFound((c) =>
    isApiPath(c.req.path) ? c.json({ error: 'not_found' }, 404) : c.text('Not Found', 404),
  );
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return isApiPath(c.req.path)
      ? c.json({ error: 'internal' }, 500)
      : c.text('Internal Server Error', 500);
  });

  app.route(base || '/', api);
  app.route(base || '/', signalr);
  const web = config.webDist ? staticRoutes(config.webDist, base) : undefined;
  if (web) app.route(base || '/', web);
  return app;
}
