import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getCommands, resetCommandRegistry } from '../commands/registry.js';
import { generateLibrary, historyFor, qualityProfiles, tags } from '../mocks/radarr/library.js';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { formatBytes, formatRelativeDate, formatRuntime } from '../ui/format.js';
import type { Movie } from './queries.js';

const ok = (name: ServiceStatus['name']): ServiceStatus => ({
  name,
  state: 'ok',
  version: '5.9.0',
  minVersion: '5.0.0',
});

const library = generateLibrary(42);
/** What the mock's GET returns: JSON drops `undefined` fields. */
const wire = (m: Movie): Movie => JSON.parse(JSON.stringify(m)) as Movie;

const downloaded = library.find((m) => m.hasFile && m.id! > 6 && m.overview && m.genres!.length)!;
const missing = library.find((m) => !m.hasFile && m.monitored && m.id! > 6)!;
const noArt = library[0]!; // no images at all
const noOverview = library[1]!; // empty overview

function renderApp(path: string | string[]) {
  const history = createMemoryHistory({ initialEntries: Array.isArray(path) ? path : [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  const view = render(<App router={router} />);
  return { router, queryClient, ...view };
}

const heading = (title: string) =>
  screen.findByRole('heading', { level: 1, name: title }, { timeout: 5000 });

/** Captures request bodies sent to `method path`, still letting the mock answer. */
function spy(method: 'put' | 'post', path: string) {
  const bodies: unknown[] = [];
  server.events.on('request:start', ({ request }) => {
    if (request.method.toLowerCase() !== method) return;
    if (!new URL(request.url).pathname.endsWith(path)) return;
    void request
      .clone()
      .json()
      .then((b) => bodies.push(b));
  });
  return bodies;
}

beforeEach(() => {
  server.use(
    http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
    http.get('*/api/services', () => HttpResponse.json([ok('radarr'), ok('sonarr')])),
  );
});
afterEach(() => {
  resetCommandRegistry();
  server.events.removeAllListeners();
});

describe('/radarr/movies/$movieId detail', () => {
  test('shows title, year, runtime, certification, genres, overview, status and path', async () => {
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const meta = screen.getByTestId('movie-meta');
    expect(meta).toHaveTextContent(String(downloaded.year));
    expect(meta).toHaveTextContent(formatRuntime(downloaded.runtime!));
    expect(meta).toHaveTextContent(downloaded.certification!);
    for (const g of downloaded.genres!) expect(screen.getByText(g)).toBeInTheDocument();
    expect(screen.getByText(downloaded.overview!)).toBeInTheDocument();
    expect(screen.getByText('Downloaded')).toBeInTheDocument();
    expect(screen.getByText(downloaded.path!)).toBeInTheDocument();
    const profile = qualityProfiles.find((p) => p.id === downloaded.qualityProfileId)!;
    expect((await screen.findAllByText(profile.name!)).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/undefined|NaN/);
  });

  test('toggling Monitored PUTs the full movie with only monitored flipped', async () => {
    const puts = spy('put', `/movie/${downloaded.id}`);
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const toggle = screen.getByRole('switch', { name: 'Monitored' });
    expect(toggle).toBeChecked();
    await userEvent.setup().click(toggle);
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ ...wire(downloaded), monitored: false });
    await waitFor(() => expect(toggle).not.toBeChecked());
  });

  test('m toggles monitored from the keyboard', async () => {
    const puts = spy('put', `/movie/${downloaded.id}`);
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    await userEvent.setup().keyboard('m');
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ ...wire(downloaded), monitored: false });
  });

  test('a second m while the first PUT is in flight is ignored', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    server.use(
      http.put('*/api/radarr/api/v3/movie/:id', async ({ request }) => {
        const body = (await request.clone().json()) as Movie;
        await held;
        return HttpResponse.json(body);
      }),
    );
    const puts = spy('put', `/movie/${downloaded.id}`);
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const user = userEvent.setup();
    await user.keyboard('m');
    await waitFor(() => expect(puts).toHaveLength(1));
    await user.keyboard('m');
    await new Promise((r) => setTimeout(r, 100));
    release();
    await new Promise((r) => setTimeout(r, 50));
    expect(puts).toHaveLength(1);
  });

  test('failed monitor, search and edit show danger toasts', async () => {
    server.use(
      http.put('*/api/radarr/api/v3/movie/:id', () => new HttpResponse('nope', { status: 500 })),
      http.post('*/api/radarr/api/v3/command', () => new HttpResponse('nope', { status: 500 })),
    );
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const user = userEvent.setup();
    await user.keyboard('m');
    expect(await screen.findByText('Couldn’t change monitoring')).toHaveAttribute(
      'data-tone',
      'danger',
    );
    await user.keyboard('s');
    expect(await screen.findByText('Couldn’t start a search')).toHaveAttribute(
      'data-tone',
      'danger',
    );
    await user.keyboard('e');
    const drawer = await screen.findByRole('dialog', { name: 'Edit movie' });
    const other = qualityProfiles.find((p) => p.id !== downloaded.qualityProfileId)!;
    await user.click(within(drawer).getByRole('button', { name: /Quality profile/ }));
    await user.click(await screen.findByRole('option', { name: other.name! }));
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Couldn’t save')).toHaveAttribute('data-tone', 'danger');
  });

  test('Search POSTs a MoviesSearch command and shows a toast', async () => {
    const posts = spy('post', '/command');
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ name: 'MoviesSearch', movieIds: [downloaded.id] });
    expect(await screen.findByText('Searching for movie')).toBeInTheDocument();
  });

  test('s searches from the keyboard', async () => {
    const posts = spy('post', '/command');
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    await userEvent.setup().keyboard('s');
    await waitFor(() =>
      expect(posts).toEqual([{ name: 'MoviesSearch', movieIds: [downloaded.id] }]),
    );
  });

  test('the Files tab lists the file with quality, size and relative path', async () => {
    const { router } = renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Files' }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'files' }));
    const file = downloaded.movieFile!;
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByText(file.relativePath!)).toBeInTheDocument();
    expect(within(panel).getByText(file.quality!.quality!.name!)).toBeInTheDocument();
    expect(within(panel).getByText(formatBytes(file.size!))).toBeInTheDocument();
    expect(within(panel).getByText('English')).toBeInTheDocument();
  });

  test('the History tab lists events with relative dates, linkable via ?tab=history', async () => {
    renderApp(`/radarr/movies/${downloaded.id}?tab=history`);
    await heading(downloaded.title!);
    expect(screen.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'true');
    const panel = await screen.findByRole('tabpanel');
    const events = historyFor(downloaded);
    expect(await within(panel).findByText('Imported')).toBeInTheDocument();
    expect(within(panel).getByText('Grabbed')).toBeInTheDocument();
    for (const e of events) {
      expect(within(panel).getAllByText(formatRelativeDate(e.date!)).length).toBeGreaterThan(0);
    }
    expect(within(panel).getAllByText(events[0]!.sourceTitle!).length).toBe(events.length);
  });

  test('no fanart: the band is a plain surface with no image element', async () => {
    renderApp(`/radarr/movies/${noArt.id}`);
    await heading(noArt.title!);
    const band = screen.getByTestId('movie-backdrop');
    expect(band.querySelector('img')).toBeNull();
    expect(band).toHaveAttribute('data-art', 'none');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  test('a movie with art shows the fanart in the band', async () => {
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const band = screen.getByTestId('movie-backdrop');
    expect(band).toHaveAttribute('data-art', 'fanart');
    expect(band.querySelector('img')?.getAttribute('src')).toContain(
      `/MediaCover/${downloaded.id}/fanart.jpg`,
    );
  });

  test('a movie with no file shows "No file" and the missing status', async () => {
    renderApp(`/radarr/movies/${missing.id}`);
    await heading(missing.title!);
    expect(screen.getByText('Missing')).toBeInTheDocument();
    expect(screen.getAllByText('No file').length).toBeGreaterThan(0);
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Files' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Files' });
    expect(await within(panel).findByText('No file')).toBeInTheDocument();
  });

  test('no overview renders nothing, not "undefined"', async () => {
    renderApp(`/radarr/movies/${noOverview.id}`);
    await heading(noOverview.title!);
    expect(screen.queryByTestId('movie-overview')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/undefined|null|NaN/);
  });

  test('Esc returns to the list with its search params', async () => {
    const listPath = '/radarr/movies?sort=year&dir=desc&f=status:missing';
    const { router } = renderApp(listPath);
    const table = await screen.findByRole('table', { name: 'Movies' }, { timeout: 5000 });
    const firstRow = within(table.querySelector('tbody')!).getAllByRole('row')[0]!;
    const user = userEvent.setup();
    await user.click(within(firstRow).getAllByRole('link')[0]!);
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/radarr\/movies\/\d+$/));
    await screen.findByTestId('movie-backdrop', {}, { timeout: 5000 });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
    expect(router.state.location.search).toEqual({
      sort: 'year',
      dir: 'desc',
      f: 'status:missing',
    });
  });

  test('Esc on a directly opened detail goes to the bare list', async () => {
    const { router } = renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    await userEvent.setup().keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
    expect(router.state.location.search).toEqual({});
  });

  test('e opens the edit drawer; saving PUTs the change and closes it', async () => {
    const puts = spy('put', `/movie/${downloaded.id}`);
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const user = userEvent.setup();
    await user.keyboard('e');
    const drawer = await screen.findByRole('dialog', { name: 'Edit movie' });
    // Shortcuts stay quiet behind the drawer.
    await user.keyboard('m');
    const other = qualityProfiles.find((p) => p.id !== downloaded.qualityProfileId)!;
    await user.click(within(drawer).getByRole('button', { name: /Quality profile/ }));
    await user.click(await screen.findByRole('option', { name: other.name! }));
    await user.click(within(drawer).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ ...wire(downloaded), qualityProfileId: other.id });
    await waitFor(() => expect(drawer).not.toHaveAttribute('open'));
  });

  test('the edit drawer shows the movie’s tags', async () => {
    const tagged = library.find((m) => m.id! > 6 && m.tags!.length > 0)!;
    renderApp(`/radarr/movies/${tagged.id}`);
    await heading(tagged.title!);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Edit' }));
    const drawer = await screen.findByRole('dialog', { name: 'Edit movie' });
    for (const id of tagged.tags!) {
      const label = tags.find((t) => t.id === id)!.label!;
      expect(within(drawer).getByText(label)).toBeInTheDocument();
    }
  });

  test('Delete asks for confirmation, and does nothing destructive in this phase', async () => {
    renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(downloaded.title!);
    expect(dialog).toHaveTextContent(/coming in Phase 1/i);
    expect(dialog).not.toHaveTextContent(/unless you choose/);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Coming in Phase 1')).toBeInTheDocument();
  });

  test('registers m, s and e while mounted, and drops them on leaving', async () => {
    const { router } = renderApp(`/radarr/movies/${downloaded.id}`);
    await heading(downloaded.title!);
    const byShortcut = (k: string) => getCommands().find((c) => c.shortcut === k)?.title;
    expect(byShortcut('m')).toBe('Movie: Toggle monitored');
    expect(byShortcut('s')).toBe('Movie: Search');
    expect(byShortcut('e')).toBe('Movie: Edit');
    expect(byShortcut('escape')).toBe('Movie: Back to movies');
    void router.navigate({ to: '/$service/movies', params: { service: 'radarr' } });
    await screen.findByRole('table', { name: 'Movies' }, { timeout: 5000 });
    expect(byShortcut('m')).toBeUndefined();
    expect(byShortcut('e')).toBeUndefined();
  });

  test.each(['99999', 'abc'])(
    'an unknown id (%s) shows "Movie not found" in the shell',
    async (id) => {
      renderApp(`/radarr/movies/${id}`);
      expect(
        await screen.findByRole('heading', { name: 'Movie not found' }, { timeout: 5000 }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to movies' })).toHaveAttribute(
        'href',
        '/radarr/movies',
      );
      // Inside the shell: the service nav is still there.
      expect(screen.getByRole('link', { name: 'Movies' })).toBeInTheDocument();
    },
  );
});
