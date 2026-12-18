import type { ServiceName, ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test } from 'vitest';
import { resetCommandRegistry } from '../commands/registry.js';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';

const LABEL: Record<'radarr' | 'qbittorrent', string> = {
  radarr: 'Radarr',
  qbittorrent: 'qBittorrent',
};

/**
 * Renders `path` with `service` unreachable (seeded in the cache and answered by the API), and
 * records every request the page makes. The gate itself only reads `/api/services`.
 */
function renderGated(path: string, service: 'radarr' | 'qbittorrent') {
  const services: ServiceStatus[] = (['radarr', 'qbittorrent'] as ServiceName[]).map((name) =>
    name === service
      ? { name, state: 'unreachable', minVersion: '5.0.0' }
      : { name, state: 'ok', version: '5.9.0', minVersion: '5.0.0' },
  );
  server.use(
    http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
    http.get('*/api/services', () => HttpResponse.json(services)),
  );
  const requests: string[] = [];
  server.events.on('request:start', ({ request }) => {
    requests.push(new URL(request.url).pathname);
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['services'], services);
  const router = createAppRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    queryClient,
  });
  render(<App router={router} />);
  return requests;
}

afterEach(() => {
  resetCommandRegistry();
  server.events.removeAllListeners();
});

describe('new screens make no calls to a gated service', () => {
  test.each([
    ['/radarr/movies', 'radarr'],
    ['/radarr/movies/1', 'radarr'],
    ['/radarr/settings/media-management', 'radarr'],
    ['/qbittorrent/torrents', 'qbittorrent'],
  ] as const)('%s', async (path, service) => {
    const requests = renderGated(path, service);
    expect(
      await screen.findByRole('heading', { name: `${LABEL[service]} is unreachable` }),
    ).toBeInTheDocument();
    // Give any stray query, poll or loader a chance to fire.
    await new Promise((r) => setTimeout(r, 100));
    expect(requests.filter((p) => /\/api\/(radarr|qbittorrent)\//.test(p))).toEqual([]);
  });
});
