import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { server } from '../test/server.js';
import { basePath } from './basePath.js';
import { apiFetch, setNavigator } from './http.js';

const unauthenticated = () => HttpResponse.json({ error: 'unauthenticated' }, { status: 401 });

function setBase(href: string) {
  const base = document.createElement('base');
  base.href = href;
  document.head.prepend(base);
}

describe('apiFetch', () => {
  afterEach(() => setNavigator(undefined));

  test('401 from any /api call navigates to /login?redirect=<current path>', async () => {
    window.history.replaceState(null, '', '/movies?sort=title');
    server.use(http.get('*/api/movies', unauthenticated));
    const navigate = vi.fn();
    setNavigator(navigate);

    const res = await apiFetch('/api/movies');

    expect(res.status).toBe(401);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/login?redirect=%2Fmovies%3Fsort%3Dtitle');
  });

  test('401 from the login endpoint itself (wrong password) does not navigate', async () => {
    window.history.replaceState(null, '', '/login');
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ error: 'invalid_credentials' }, { status: 401 }),
      ),
    );
    const navigate = vi.fn();
    setNavigator(navigate);

    const res = await apiFetch('/api/auth/login', { method: 'POST', body: '{}' });

    expect(res.status).toBe(401);
    expect(navigate).not.toHaveBeenCalled();
  });

  test('401 while already on /login does not navigate', async () => {
    window.history.replaceState(null, '', '/login?redirect=%2Fmovies');
    server.use(http.get('*/api/movies', unauthenticated));
    const navigate = vi.fn();
    setNavigator(navigate);

    await apiFetch('/api/movies');

    expect(navigate).not.toHaveBeenCalled();
  });

  test('apiFetch prefixes basePath (/arrtemis)', async () => {
    setBase('/arrtemis/');
    window.history.replaceState(null, '', '/arrtemis/series/12');
    expect(basePath()).toBe('/arrtemis');
    const seen: string[] = [];
    server.use(
      http.get('*/api/series', ({ request }) => {
        seen.push(new URL(request.url).pathname);
        return unauthenticated();
      }),
    );
    const navigate = vi.fn();
    setNavigator(navigate);

    await apiFetch('/api/series');

    expect(seen).toEqual(['/arrtemis/api/series']);
    // The redirect target is relative to the base path.
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/login?redirect=%2Fseries%2F12');
  });

  test('basePath is empty at the root', () => {
    expect(basePath()).toBe('');
  });
});
