import { delay, http, HttpResponse } from 'msw';
import type { Provider } from '../settings/provider/model.js';
import { listProviders, saveProvider, schemaFor } from './providers.js';
import { maindata, torrentList } from './qbit.js';
import { radarrHandlers } from './radarr/handlers.js';
import { getScenario, session, setScenario } from './store.js';
import { servicesFor } from './services.js';

const SLOW_MS = 1500;
const unauthenticated = () => HttpResponse.json({ error: 'unauthenticated' }, { status: 401 });
const isOwnAuthRoute = (path: string) => path === '/api/session' || path.startsWith('/api/auth/');

const stateOf = (service: string) => servicesFor(getScenario()).find((s) => s.name === service);

export const handlers = [
  // Cross-cutting behaviour, then fall through (a resolver that returns nothing passes on).
  http.all('/api/*', async ({ request }) => {
    if (getScenario() === 'slow') await delay(SLOW_MS);
    const path = new URL(request.url).pathname;
    if (isOwnAuthRoute(path)) return;
    if (getScenario() === 'session-expired') {
      // One-shot: expire the session, then behave normally so login works again.
      session.user = null;
      setScenario('default');
      return unauthenticated();
    }
    if (session.user === null) return unauthenticated();
  }),

  http.get('/api/session', () =>
    HttpResponse.json(
      session.user === null
        ? { authenticated: false, mode: 'password' }
        : { authenticated: true, mode: 'password', username: session.user },
    ),
  ),

  http.post('/api/auth/login', async ({ request }) => {
    const body = (await request.json().catch(() => null)) as {
      username?: string;
      password?: string;
    } | null;
    if (!body?.username || !body.password) {
      return HttpResponse.json({ error: 'bad_request' }, { status: 400 });
    }
    if (body.password === 'wrong') {
      return HttpResponse.json({ error: 'invalid_credentials' }, { status: 401 });
    }
    session.user = body.username;
    return new HttpResponse(null, { status: 204 });
  }),

  http.post('/api/auth/logout', () => {
    session.user = null;
    return new HttpResponse(null, { status: 204 });
  }),

  http.get('/api/services', () => HttpResponse.json(servicesFor(getScenario()))),

  // qBittorrent through the proxy.
  http.get('/api/qbittorrent/api/v2/app/version', () => HttpResponse.text('v5.0.4')),
  http.get('/api/qbittorrent/api/v2/sync/maindata', ({ request }) => {
    const rid = Number(new URL(request.url).searchParams.get('rid') ?? 0);
    return HttpResponse.json(maindata(Number.isFinite(rid) ? rid : 0));
  }),
  http.get('/api/qbittorrent/api/v2/torrents/info', () => HttpResponse.json(torrentList())),

  // Radarr library (before the generic provider routes, which would swallow `movie`, `tag`, ...).
  ...radarrHandlers,

  // *arr provider endpoints used by the dev harness (`v3` for Radarr/Sonarr, `v1` for Prowlarr).
  http.get('/api/:service/api/:version/:kind/schema', ({ params }) =>
    HttpResponse.json(schemaFor(String(params.service), String(params.kind)) ?? []),
  ),
  http.post('/api/:service/api/:version/:kind/test', () => HttpResponse.json({})),
  http.get('/api/:service/api/:version/:kind', ({ params }) => {
    const service = String(params.service);
    if (stateOf(service)?.state !== 'ok') {
      return HttpResponse.json({ error: 'upstream_unreachable', service }, { status: 502 });
    }
    return HttpResponse.json(listProviders(service, String(params.kind)));
  }),
  http.put('/api/:service/api/:version/:kind/:id', async ({ params, request }) => {
    const value = (await request.json()) as Provider;
    return HttpResponse.json(saveProvider(String(params.service), String(params.kind), value));
  }),
];
