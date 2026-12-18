import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { arrClient, qbitClient } from './clients.js';
import { setNavigator, setUpstreamUnauthorizedHandler } from './http.js';

const unauthenticated = () => HttpResponse.json({ error: 'unauthenticated' }, { status: 401 });

describe('API client factories', () => {
  afterEach(() => {
    setNavigator(undefined);
    setUpstreamUnauthorizedHandler(undefined);
  });

  test('arrClient goes through the base path and the 401 handling', async () => {
    const base = document.createElement('base');
    base.href = '/arrtemis/';
    document.head.prepend(base);
    window.history.replaceState(null, '', '/arrtemis/radarr/movies');
    const seen: string[] = [];
    server.use(
      http.get('*/api/radarr/api/v3/system/status', ({ request }) => {
        seen.push(new URL(request.url).pathname);
        return unauthenticated();
      }),
    );
    const navigate = vi.fn();
    setNavigator(navigate);

    const { response } = await arrClient('radarr').GET('/api/v3/system/status');

    expect(response.status).toBe(401);
    expect(seen).toEqual(['/arrtemis/api/radarr/api/v3/system/status']);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/login?redirect=%2Fradarr%2Fmovies');
  });

  test('qbitClient reports upstream_unauthorized and does not navigate', async () => {
    server.use(
      http.get('*/api/qbittorrent/api/v2/app/version', () =>
        HttpResponse.json(
          { error: 'upstream_unauthorized', service: 'qbittorrent' },
          { status: 502 },
        ),
      ),
    );
    const navigate = vi.fn();
    const onUpstream = vi.fn();
    setNavigator(navigate);
    setUpstreamUnauthorizedHandler(onUpstream);

    await expect(qbitClient().version()).rejects.toThrow();

    expect(navigate).not.toHaveBeenCalled();
    expect(onUpstream).toHaveBeenCalledExactlyOnceWith('qbittorrent');
  });
});

test('in the app, upstream_unauthorized refetches services (the gate shows), no /login', async () => {
  const ok: ServiceStatus = { name: 'radarr', state: 'ok', version: '9', minVersion: '5.0.0' };
  let services: ServiceStatus[] = [ok];
  let fetches = 0;
  server.use(
    http.get('*/api/session', () =>
      HttpResponse.json({ authenticated: true, mode: 'password', username: 'admin' }),
    ),
    http.get('*/api/services', () => {
      fetches++;
      return HttpResponse.json(services);
    }),
    http.get('*/api/radarr/api/v3/system/status', () =>
      HttpResponse.json({ error: 'upstream_unauthorized', service: 'radarr' }, { status: 502 }),
    ),
  );
  const history = createMemoryHistory({ initialEntries: ['/radarr/movies'] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  render(<App router={router} />);
  await screen.findByRole('heading', { name: 'Movies' });
  const before = fetches;

  services = [{ ...ok, state: 'unauthorized' }];
  await arrClient('radarr').GET('/api/v3/system/status');

  await waitFor(() => expect(fetches).toBeGreaterThan(before));
  expect(
    await screen.findByText('Radarr rejected the API key. Check RADARR_API_KEY.'),
  ).toBeInTheDocument();
  expect(router.state.location.pathname).toBe('/radarr/movies');
});
