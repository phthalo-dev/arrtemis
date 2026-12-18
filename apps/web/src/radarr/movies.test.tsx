import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getCommands, resetCommandRegistry } from '../commands/registry.js';
import { generateLibrary, qualityProfiles } from '../mocks/radarr/library.js';
import { VIEW_STORAGE_KEY } from './movieView.js';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { formatBytes } from '../ui/format.js';

const ok = (name: ServiceStatus['name']): ServiceStatus => ({
  name,
  state: 'ok',
  version: '5.9.0',
  minVersion: '5.0.0',
});

const library = generateLibrary(42);

function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  const view = render(<App router={router} />);
  return { router, queryClient, ...view };
}

beforeEach(() => {
  server.use(
    http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
    http.get('*/api/services', () => HttpResponse.json([ok('radarr'), ok('sonarr')])),
  );
});
afterEach(() => resetCommandRegistry());

const table = () => screen.findByRole('table', { name: 'Movies' }, { timeout: 5000 });
/** Body rows in display order. */
const bodyRows = async () => within((await table()).querySelector('tbody')!).getAllByRole('row');
const rowOf = (title: string) => screen.getByText(title).closest('tr')!;

describe('/radarr/movies list', () => {
  test('shows a row per movie with title, year, status, quality profile and size', async () => {
    renderApp('/radarr/movies');
    expect(await screen.findByRole('heading', { name: 'Movies' })).toBeInTheDocument();
    expect(await bodyRows()).toHaveLength(300);
    expect(screen.getByText('300')).toBeInTheDocument();

    const downloaded = library.find((m) => m.hasFile && m.id! > 6)!;
    const row = within(rowOf(downloaded.title!));
    expect(row.getByText(String(downloaded.year))).toBeInTheDocument();
    expect(row.getByText('Downloaded')).toBeInTheDocument();
    const profile = qualityProfiles.find((p) => p.id === downloaded.qualityProfileId)!;
    expect(row.getByText(profile.name!)).toBeInTheDocument();
    expect(row.getByText(formatBytes(downloaded.sizeOnDisk!))).toBeInTheDocument();

    const missing = library.find((m) => !m.hasFile && m.monitored)!;
    expect(within(rowOf(missing.title!)).getByText('Missing')).toBeInTheDocument();
  });

  test('sort and filters come from the URL, and survive a fresh render of it', async () => {
    const first = renderApp('/radarr/movies?sort=year&dir=desc&f=status:missing');
    const expected = library
      .filter((m) => !m.hasFile && m.monitored)
      .sort((a, b) => b.year! - a.year! || a.sortTitle!.localeCompare(b.sortTitle!));
    let rows = await bodyRows();
    expect(rows).toHaveLength(expected.length);
    expect(within(rows[0]!).getByText(String(expected[0]!.year))).toBeInTheDocument();
    rows.forEach((r) => expect(within(r).getByText('Missing')).toBeInTheDocument());
    // The active filter shows as a removable chip.
    expect(screen.getByRole('button', { name: /Remove Status/ })).toBeInTheDocument();

    const href = first.router.state.location.href;
    first.unmount();
    renderApp(href);
    rows = await bodyRows();
    expect(rows).toHaveLength(expected.length);
    expect(within(rows[0]!).getByText(String(expected[0]!.year))).toBeInTheDocument();
  });

  test('clicking a column header sorts and writes the URL', async () => {
    const { router } = renderApp('/radarr/movies');
    await table();
    await userEvent.setup().click(screen.getByRole('button', { name: /^Year/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sort: 'year' }));
    const rows = await bodyRows();
    // Years sort newest first on the first click.
    const newest = Math.max(...library.map((m) => m.year!));
    expect(within(rows[0]!).getByText(String(newest))).toBeInTheDocument();
  });

  test('grid view renders a poster card per movie; broken art falls back to the title', async () => {
    renderApp('/radarr/movies?view=grid');
    const grid = await screen.findByRole('list', { name: 'Movies' }, { timeout: 5000 });
    expect(within(grid).getAllByRole('listitem')).toHaveLength(300);

    // Movie 1 has no images at all: a title card, no <img>.
    const noArt = library[0]!;
    const noArtCard = within(grid).getAllByText(noArt.title!)[0]!.closest('[role="listitem"]')!;
    expect(within(noArtCard as HTMLElement).queryByRole('img')).not.toBeInTheDocument();

    // Movie 6's poster 404s: the image errors and the title card replaces it.
    const broken = library[5]!;
    const img = within(grid).getByRole('img', { name: broken.title! });
    fireEvent.error(img);
    expect(within(grid).queryByRole('img', { name: broken.title! })).not.toBeInTheDocument();
    expect(within(grid).getAllByText(broken.title!).length).toBeGreaterThanOrEqual(2);
  });

  test('j, j, Enter opens the second movie', async () => {
    const { router } = renderApp('/radarr/movies');
    const rows = await bodyRows();
    const secondId = rows[1]!.getAttribute('data-key');
    const user = userEvent.setup();
    await user.keyboard('j');
    expect(rows[0]).toHaveFocus();
    await user.keyboard('j');
    expect(rows[1]).toHaveFocus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/radarr/movies/${secondId}`));
  });

  test('Esc back from a movie opened with Enter puts focus back on its row; j continues', async () => {
    const { router } = renderApp('/radarr/movies');
    await bodyRows();
    const user = userEvent.setup();
    await user.keyboard('jjj');
    const opened = (await bodyRows())[2]!.getAttribute('data-key');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/radarr/movies/${opened}`));
    await screen.findByTestId('movie-backdrop', {}, { timeout: 5000 });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/radarr/movies'));
    let rows = await bodyRows();
    await waitFor(() => expect(rows[2]).toHaveFocus());
    await user.keyboard('j');
    rows = await bodyRows();
    expect(rows[3]).toHaveFocus();
  });

  test('a first visit to the list takes no focus', async () => {
    renderApp('/radarr/movies');
    await bodyRows();
    await new Promise((r) => setTimeout(r, 50));
    expect(document.activeElement).toBe(document.body);
  });

  test('/ focuses the filter input, and Esc clears it', async () => {
    renderApp('/radarr/movies');
    await table();
    const user = userEvent.setup();
    await user.keyboard('/');
    const input = screen.getByRole('searchbox', { name: 'Filter movies' });
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
    await user.keyboard('heat');
    expect(input).toHaveValue('heat');
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
    await user.keyboard('{Escape}');
    expect(input).not.toHaveFocus();
  });

  test('registers its commands', async () => {
    renderApp('/radarr/movies');
    await table();
    const titles = getCommands().map((c) => c.title);
    expect(titles).toEqual(
      expect.arrayContaining([
        'Movies: Filter',
        'Movies: Toggle grid/list',
        'Movies: Sort by…',
        'Movies: Add movie',
      ]),
    );
    expect(getCommands().find((c) => c.title === 'Movies: Toggle grid/list')?.shortcut).toBe('v');
  });

  test('v toggles to the grid and back', async () => {
    const { router } = renderApp('/radarr/movies');
    await table();
    const user = userEvent.setup();
    await user.keyboard('v');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'grid' }));
    expect(await screen.findByRole('list', { name: 'Movies' })).toBeInTheDocument();
    await user.keyboard('v');
    // Back to the default: the param is left out, not written as `view=list`.
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  test('v and / do nothing while the sort menu is open', async () => {
    const { router } = renderApp('/radarr/movies');
    await table();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /^Sort by/ }));
    await screen.findByRole('menu');
    await user.keyboard('v/');
    await new Promise((r) => setTimeout(r, 50));
    expect(router.state.location.search).toEqual({});
    expect(screen.getByRole('searchbox', { name: 'Filter movies' })).not.toHaveFocus();
  });

  test('a bare URL shows the default list, whatever an older version stored', async () => {
    localStorage.setItem(
      VIEW_STORAGE_KEY,
      JSON.stringify({ view: 'grid', sort: 'year', dir: 'desc', f: 'status:missing' }),
    );
    const { router } = renderApp('/radarr/movies');
    const rows = await bodyRows();
    expect(rows).toHaveLength(300);
    const first = [...library].sort((a, b) =>
      a.sortTitle!.localeCompare(b.sortTitle!, undefined, { sensitivity: 'base', numeric: true }),
    )[0]!;
    expect(within(rows[0]!).getByText(first.title!)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove .* filter$/ })).not.toBeInTheDocument();
    expect(router.state.location.search).toEqual({});
  });

  test('a garbage URL renders the default list with no filter chips', async () => {
    renderApp('/radarr/movies?view=bogus&sort=nope&dir=up&f=%25%25%25,bogus:1');
    expect(await bodyRows()).toHaveLength(300);
    expect(screen.queryByRole('list', { name: 'Movies' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove .* filter$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit .* filter$/ })).not.toBeInTheDocument();
  });

  test.each([
    ['the view options', '/radarr/movies', 'View options', 'View options'],
    [
      'a filter chip editor',
      '/radarr/movies?f=status:missing',
      'Edit Status filter',
      'Status filter',
    ],
  ])('%s stay open, with focus inside, across a live update', async (_, path, trigger, popup) => {
    const { queryClient } = renderApp(path);
    await table();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: trigger }));
    const dialog = await screen.findByRole('dialog', { name: popup });
    expect(dialog).toHaveAttribute('data-open');
    const box = within(dialog).getAllByRole('checkbox')[0]!;
    box.focus();
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    let refetched = false;
    server.use(
      http.get('*/api/radarr/api/v3/movie', () => {
        refetched = true;
        return HttpResponse.json(library.map((m) => ({ ...m })));
      }),
    );
    await act(() => queryClient.invalidateQueries({ queryKey: ['radarr', 'movie'] }));
    await waitFor(() => expect(refetched).toBe(true));
    await act(() => new Promise((r) => setTimeout(r, 50)));

    expect(dialog.isConnected).toBe(true);
    expect(dialog).toHaveAttribute('data-open');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  test('an empty library shows the empty state with an Add movie call to action', async () => {
    server.use(http.get('*/api/radarr/api/v3/movie', () => HttpResponse.json([])));
    renderApp('/radarr/movies');
    const heading = await screen.findByRole(
      'heading',
      { name: 'No movies yet' },
      { timeout: 5000 },
    );
    const empty = heading.closest<HTMLElement>('[class*="list-empty"]')!;
    await userEvent.setup().click(within(empty).getByRole('button', { name: 'Add movie' }));
    expect(await screen.findByText('Coming in Phase 1')).toBeInTheDocument();
  });

  test('long and non-Latin titles are truncated with an ellipsis', async () => {
    renderApp('/radarr/movies');
    await table();
    for (const title of [library[2]!.title!, library[3]!.title!] as string[]) {
      const el = within(rowOf(title)).getByText(title);
      expect(el.className).toMatch(/ellipsis/);
      expect(el).toHaveAttribute('title', title);
    }
  });

  test('a live movie invalidation keeps the focused row focused', async () => {
    const { queryClient } = renderApp('/radarr/movies');
    const rows = await bodyRows();
    const user = userEvent.setup();
    for (let i = 0; i < 5; i++) await user.keyboard('j');
    const focused = rows[4]!;
    const key = focused.getAttribute('data-key');
    expect(focused).toHaveFocus();

    // The refetch brings a new movie that sorts first, so every index shifts by one.
    let refetched = false;
    server.use(
      http.get('*/api/radarr/api/v3/movie', () => {
        refetched = true;
        return HttpResponse.json([
          { ...library[10]!, id: 999, title: 'AAA New Arrival', sortTitle: 'aaa new arrival' },
          ...library.map((m) => ({ ...m })),
        ]);
      }),
    );
    await act(() => queryClient.invalidateQueries({ queryKey: ['radarr', 'movie'] }));
    await waitFor(() => expect(refetched).toBe(true));
    await screen.findByText('AAA New Arrival');
    expect(document.activeElement).toHaveAttribute('data-key', key);
    // j continues from the same movie, not from the old index.
    await user.keyboard('j');
    const after = await bodyRows();
    const at = after.findIndex((r) => r.getAttribute('data-key') === key);
    expect(after[at + 1]).toHaveFocus();
  });

  test('is not found under another service', async () => {
    const { router } = renderApp('/sonarr/movies');
    const notFound = () =>
      router.state.matches.some(
        (m) => m.status === 'notFound' || (m.error as { isNotFound?: boolean })?.isNotFound,
      );
    await waitFor(() => expect(notFound()).toBe(true));
    expect(screen.queryByRole('table', { name: 'Movies' })).not.toBeInTheDocument();
  });
});

describe('title link', () => {
  test('each title links to its detail page', async () => {
    renderApp('/radarr/movies');
    await table();
    const heat = library[7]!;
    expect(within(rowOf(heat.title!)).getByRole('link', { name: heat.title! })).toHaveAttribute(
      'href',
      `/radarr/movies/${heat.id}`,
    );
  });
});
