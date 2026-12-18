import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { README_CONFIG_URL } from './ServiceGate.js';

type Session = { authenticated: boolean; mode: 'none' | 'password'; username?: string };

const ok = (name: ServiceStatus['name'], minVersion = '1.0.0'): ServiceStatus => ({
  name,
  state: 'ok',
  version: '9.9.9',
  minVersion,
});

function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  // No retries: error states should show at once.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  render(<App router={router} />);
  return router;
}

function mockApi(
  services: ServiceStatus[],
  session: Session = { authenticated: false, mode: 'none' },
) {
  server.use(
    http.get('*/api/session', () => HttpResponse.json(session)),
    http.get('*/api/services', () => HttpResponse.json(services)),
  );
}

const switcher = () => screen.findByRole('group', { name: 'Services' });

describe('app shell and service switcher', () => {
  test('switcher lists only configured services, in order', async () => {
    mockApi([ok('prowlarr'), ok('radarr'), ok('qbittorrent')]);
    renderApp('/radarr/movies');
    const links = within(await switcher()).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Radarr', 'Prowlarr', 'qBittorrent']);
    expect(within(await switcher()).queryByText('Sonarr')).not.toBeInTheDocument();
  });

  test('/ redirects to first ok service', async () => {
    mockApi([
      { name: 'radarr', state: 'unreachable', minVersion: '5.0.0' },
      ok('sonarr'),
      ok('prowlarr'),
    ]);
    const router = renderApp('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/sonarr/series'));
    expect(await screen.findByRole('heading', { name: 'Series' })).toBeInTheDocument();
  });

  test('unsupported service shows exact version message', async () => {
    mockApi([{ name: 'radarr', state: 'unsupported', version: '4.7.5', minVersion: '5.0.0' }]);
    renderApp('/radarr/movies');
    expect(
      await screen.findByText(
        "Radarr 4.7.5 isn't supported. arrtemis needs Radarr 5.0.0 or newer.",
      ),
    ).toBeInTheDocument();
  });

  test('unreachable and unauthorized states render their messages; other services still usable', async () => {
    mockApi([
      { name: 'radarr', state: 'unreachable', minVersion: '5.0.0' },
      { name: 'sonarr', state: 'unauthorized', version: '4.0.1', minVersion: '4.0.0' },
      ok('prowlarr'),
      { name: 'qbittorrent', state: 'unauthorized', minVersion: '5.0.0' },
    ]);
    const router = renderApp('/radarr/movies');
    const user = userEvent.setup();
    expect(
      await screen.findByText("Can't reach Radarr. Check RADARR_URL and that Radarr is running."),
    ).toBeInTheDocument();

    // A service that needs attention says so to assistive tech, not only with a dot.
    expect(within(await switcher()).getByRole('link', { name: 'Radarr' })).toHaveAttribute(
      'aria-description',
      'Unreachable',
    );

    await user.click(within(await switcher()).getByRole('link', { name: 'Sonarr' }));
    expect(
      await screen.findByText('Sonarr rejected the API key. Check SONARR_API_KEY.'),
    ).toBeInTheDocument();

    await user.click(within(await switcher()).getByRole('link', { name: 'qBittorrent' }));
    expect(
      await screen.findByText(
        'qBittorrent rejected the login. Check QBITTORRENT_USERNAME and QBITTORRENT_PASSWORD.',
      ),
    ).toBeInTheDocument();

    await user.click(within(await switcher()).getByRole('link', { name: 'Prowlarr' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/prowlarr/indexers'));
    expect(await screen.findByRole('heading', { name: 'Indexers' })).toBeInTheDocument();
    expect(screen.getByText('Coming soon')).toBeInTheDocument();
    // Its sections are in the sidebar, and they navigate.
    await user.click(screen.getByRole('link', { name: 'Stats' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/prowlarr/stats'));
    expect(await screen.findByRole('heading', { name: 'Stats' })).toBeInTheDocument();
  });

  test('no services configured shows setup guidance linking to README config section', async () => {
    mockApi([]);
    const router = renderApp('/');
    expect(await screen.findByText('No services configured')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /configuration/i })).toHaveAttribute(
      'href',
      README_CONFIG_URL,
    );
    expect(router.state.location.pathname).toBe('/');
  });

  test('/$service for an unconfigured service shows "Not configured"', async () => {
    mockApi([ok('radarr')]);
    renderApp('/sonarr');
    expect(await screen.findByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText(/SONARR_URL/)).toBeInTheDocument();
  });

  test('/$service redirects to its first section', async () => {
    mockApi([ok('radarr'), ok('qbittorrent')]);
    const router = renderApp('/qbittorrent');
    await waitFor(() => expect(router.state.location.pathname).toBe('/qbittorrent/torrents'));
    expect(await screen.findByRole('heading', { name: 'Torrents' })).toBeInTheDocument();
    const current = screen.getByRole('link', { name: 'Torrents' });
    expect(current).toHaveAttribute('aria-current', 'page');
  });

  test('a 5xx on /api/session shows the arrtemis error state, and Retry recovers', async () => {
    server.use(
      http.get('*/api/session', () => HttpResponse.json({ error: 'boom' }, { status: 503 })),
      http.get('*/api/services', () => HttpResponse.json([ok('radarr')])),
    );
    const router = renderApp('/radarr/movies');
    expect(await screen.findByText("Can't reach the arrtemis server.")).toBeInTheDocument();

    mockApi([ok('radarr')]);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Movies' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/radarr/movies');
  });

  test('a network failure on /api/services shows the arrtemis error state', async () => {
    server.use(
      http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
      http.get('*/api/services', () => HttpResponse.error()),
    );
    renderApp('/');
    expect(await screen.findByText("Can't reach the arrtemis server.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  test('theme toggle stores the preference', async () => {
    mockApi([ok('radarr')]);
    renderApp('/radarr/movies');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: 'Light' }));
    expect(localStorage.getItem('arrtemis:theme')).toBe('light');
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
  });

  test('sign out is offered only in password mode, and ends the session', async () => {
    let session: Session = { authenticated: true, mode: 'password', username: 'admin' };
    const logouts: string[] = [];
    server.use(
      http.get('*/api/session', () => HttpResponse.json(session)),
      http.get('*/api/services', () => HttpResponse.json([ok('radarr')])),
      http.post('*/api/auth/logout', () => {
        logouts.push('logout');
        session = { authenticated: false, mode: 'password' };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const router = renderApp('/radarr/movies');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(await screen.findByLabelText('Username')).toBeInTheDocument();
    expect(logouts).toEqual(['logout']);
  });

  test('the /$service route context carries the service status', async () => {
    const unauthorized: ServiceStatus = {
      name: 'sonarr',
      state: 'unauthorized',
      version: '4.0.1',
      minVersion: '4.0.0',
    };
    mockApi([ok('radarr'), unauthorized]);
    const router = renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    const ctx = () =>
      router.state.matches.find((m) => m.routeId === '/$service')?.context as
        { service?: string; status?: ServiceStatus } | undefined;
    expect(ctx()?.status).toEqual(ok('radarr'));

    await router.navigate({ to: '/$service', params: { service: 'sonarr' } });
    await waitFor(() => expect(ctx()?.service).toBe('sonarr'));
    expect(ctx()?.status).toEqual(unauthorized);

    await router.navigate({ to: '/$service', params: { service: 'prowlarr' } });
    await waitFor(() => expect(ctx()?.service).toBe('prowlarr'));
    expect(ctx()?.status).toBeUndefined();
  });

  test('sign out clears every cached query', async () => {
    let session: Session = { authenticated: true, mode: 'password', username: 'admin' };
    server.use(
      http.get('*/api/session', () => HttpResponse.json(session)),
      http.get('*/api/services', () => HttpResponse.json([ok('radarr')])),
      http.post('*/api/auth/logout', () => {
        session = { authenticated: false, mode: 'password' };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const router = renderApp('/radarr/movies');
    const { queryClient } = router.options.context;
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    await screen.findByLabelText('Username');
    expect(queryClient.getQueryData(['services'])).toBeUndefined();
  });

  test.each([
    ['a non-ok response', () => HttpResponse.json({ error: 'internal' }, { status: 500 })],
    ['a network error', () => HttpResponse.error()],
  ])('a failed sign out (%s) stays put and says so', async (_label, logout) => {
    server.use(
      http.get('*/api/session', () =>
        HttpResponse.json({ authenticated: true, mode: 'password', username: 'admin' }),
      ),
      http.get('*/api/services', () => HttpResponse.json([ok('radarr')])),
      http.post('*/api/auth/logout', logout),
    );
    const router = renderApp('/radarr/movies');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't sign out. Try again.");
    expect(router.state.location.pathname).toBe('/radarr/movies');
    expect(screen.getByRole('heading', { name: 'Movies' })).toBeInTheDocument();
  });

  test('no sign out with AUTH=none', async () => {
    mockApi([ok('radarr')]);
    renderApp('/radarr/movies');
    await screen.findByRole('heading', { name: 'Movies' });
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  test('session expiry: a 401 on a services refetch goes to /login and back to the same page', async () => {
    let session: Session = { authenticated: true, mode: 'password', username: 'admin' };
    server.use(
      http.get('*/api/session', () => HttpResponse.json(session)),
      http.get('*/api/services', () =>
        session.authenticated
          ? HttpResponse.json([ok('radarr'), ok('sonarr')])
          : HttpResponse.json({ error: 'unauthenticated' }, { status: 401 }),
      ),
      http.post('*/api/auth/login', () => {
        session = { authenticated: true, mode: 'password', username: 'admin' };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const router = renderApp('/sonarr/wanted?page=3');
    expect(await screen.findByRole('heading', { name: 'Wanted' })).toBeInTheDocument();

    // The server forgets the session; the next refetch (window focus) gets a 401.
    session = { authenticated: false, mode: 'password' };
    window.dispatchEvent(new Event('visibilitychange'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toEqual({ redirect: '/sonarr/wanted?page=3' });

    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Username'), 'admin');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/sonarr/wanted'));
    expect(router.state.location.search).toEqual({ page: 3 });
    expect(await screen.findByRole('heading', { name: 'Wanted' })).toBeInTheDocument();
  });
});
