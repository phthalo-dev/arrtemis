import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { createAppRouter, App } from '../router.js';
import { server } from '../test/server.js';

type Session = { authenticated: boolean; mode: 'none' | 'password'; username?: string };

function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createAppRouter({ history });
  render(<App router={router} />);
  return router;
}

/** A tiny fake of the server's auth: logging in with admin/secret flips the session. */
function fakeAuth(session: Session, loginStatus?: 401 | 429) {
  let current = session;
  const logins: unknown[] = [];
  server.use(
    http.get('*/api/session', () => HttpResponse.json(current)),
    http.get('*/api/services', () =>
      HttpResponse.json([{ name: 'radarr', state: 'ok', version: '5.1.0', minVersion: '5.0.0' }]),
    ),
    http.post('*/api/auth/login', async ({ request }) => {
      logins.push(await request.json());
      if (loginStatus === 401)
        return HttpResponse.json({ error: 'invalid_credentials' }, { status: 401 });
      if (loginStatus === 429)
        return HttpResponse.json(
          { error: 'too_many_attempts' },
          { status: 429, headers: { 'Retry-After': '600' } },
        );
      current = { authenticated: true, mode: 'password', username: 'admin' };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { logins };
}

async function submitLogin(username = 'admin', password = 'secret') {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Username'), username);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('auth gate and login', () => {
  test('unauthenticated visit redirects to /login with the current path', async () => {
    fakeAuth({ authenticated: false, mode: 'password' });
    const router = renderApp('/movies?sort=title');
    await screen.findByLabelText('Username');
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toEqual({ redirect: '/movies?sort=title' });
  });

  test('successful login returns to ?redirect target', async () => {
    const { logins } = fakeAuth({ authenticated: false, mode: 'password' });
    const router = renderApp('/login?redirect=%2Fmovies%3Fsort%3Dtitle');

    await submitLogin();

    await waitFor(() => expect(router.state.location.pathname).toBe('/movies'));
    expect(router.state.location.searchStr).toBe('?sort=title');
    expect(logins).toEqual([{ username: 'admin', password: 'secret' }]);
  });

  test('successful login without a redirect lands on the shell', async () => {
    fakeAuth({ authenticated: false, mode: 'password' });
    const router = renderApp('/login');
    await submitLogin();
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
    expect(await screen.findByTestId('app-shell')).toBeInTheDocument();
  });

  test('search params survive a login round-trip with their types', async () => {
    fakeAuth({ authenticated: false, mode: 'password' });
    const router = renderApp('/radarr/movies?page=2');
    await screen.findByLabelText('Username');
    expect(router.state.location.search).toEqual({ redirect: '/radarr/movies?page=2' });

    await submitLogin();

    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
    expect(router.state.location.search).toEqual({ page: 2 });
    expect(await screen.findByRole('heading', { name: 'Movies' })).toBeInTheDocument();
  });

  test('an off-site redirect is ignored', async () => {
    fakeAuth({ authenticated: false, mode: 'password' });
    const router = renderApp('/login?redirect=%2F%2Fevil.example%2F');
    await submitLogin();
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
  });

  test('an off-site redirect is ignored when already signed in', async () => {
    fakeAuth({ authenticated: true, mode: 'password', username: 'admin' });
    const router = renderApp('/login?redirect=%2F%2Fevil.example%2F');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
  });

  test('401 shows "Incorrect username or password"; 429 shows "Too many attempts. Try again in a few minutes."', async () => {
    fakeAuth({ authenticated: false, mode: 'password' }, 401);
    const router = renderApp('/login');
    await submitLogin('admin', 'wrong');
    expect(await screen.findByText('Incorrect username or password')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');

    server.resetHandlers();
    fakeAuth({ authenticated: false, mode: 'password' }, 429);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(
      await screen.findByText('Too many attempts. Try again in a few minutes.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Incorrect username or password')).not.toBeInTheDocument();
  });

  test('AUTH=none never shows login', async () => {
    fakeAuth({ authenticated: false, mode: 'none' });
    const router = renderApp('/login?redirect=%2Fqueue');
    await waitFor(() => expect(router.state.location.pathname).toBe('/queue'));
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();

    const root = renderApp('/');
    expect(await screen.findAllByTestId('app-shell')).not.toHaveLength(0);
    expect(root.state.location.pathname).toBe('/radarr/movies');
    expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
  });

  test('works under a base path (/arrtemis)', async () => {
    const base = document.createElement('base');
    base.href = '/arrtemis/';
    document.head.prepend(base);
    const seen: string[] = [];
    server.use(
      http.get('*/api/session', ({ request }) => {
        seen.push(new URL(request.url).pathname);
        return HttpResponse.json({ authenticated: false, mode: 'password' });
      }),
    );
    const router = renderApp('/arrtemis/movies');
    await screen.findByLabelText('Username');
    expect(seen[0]).toBe('/arrtemis/api/session');
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toEqual({ redirect: '/movies' });
    expect(router.history.location.pathname).toBe('/arrtemis/login');
  });

  test('an authenticated user visiting /login goes to the shell', async () => {
    fakeAuth({ authenticated: true, mode: 'password', username: 'admin' });
    const router = renderApp('/login');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
  });
});
