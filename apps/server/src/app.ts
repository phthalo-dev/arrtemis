import { Hono } from 'hono';
import { originCheck } from './auth/origin.js';
import { authRoutes, sessionHandler } from './auth/routes.js';
import { requireSession } from './auth/session.js';
import { arrRoutes } from './proxy/arr.js';
import { qbitRoutes } from './proxy/qbit.js';
import { signalrHttpRoutes } from './proxy/signalr.js';
import type { Config } from './config.js';

export interface AppDeps {
  /** Overrides the 30 s *arr proxy upstream timeout (tests). */
  upstreamTimeoutMs?: number;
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
  api.route('/api', arrRoutes({ timeoutMs: deps.upstreamTimeoutMs }));
  api.route('/api', qbitRoutes({ timeoutMs: deps.upstreamTimeoutMs }));
  // Later route groups mount here, e.g. api.route('/api/radarr', radarrRoutes()).

  // SignalR negotiate (HTTP); the websocket upgrade is handled by attachSignalrProxy.
  const signalr = new Hono<AppEnv>();
  signalr.use('/signalr/*', requireSession);
  signalr.route('/', signalrHttpRoutes({ timeoutMs: deps.upstreamTimeoutMs }));

  app.route(base || '/', api);
  app.route(base || '/', signalr);
  return app;
}
