import type { MaindataDelta, Torrent } from '@arrtemis/qbit-client';
import type { ServiceStatus } from '@arrtemis/server/types';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getCommands, resetCommandRegistry } from '../commands/registry.js';
import { App, createAppRouter } from '../router.js';
import { server } from '../test/server.js';
import { formatBytes, formatSpeed } from '../ui/format.js';
import { DeleteTorrentDialog } from './TorrentDrawer.js';

const ok = (name: ServiceStatus['name']): ServiceStatus => ({
  name,
  state: 'ok',
  version: '5.0.4',
  minVersion: '5.0.0',
});

const now = Math.floor(Date.now() / 1000);
const hashOf = (c: string) => c.repeat(40);

function torrent(c: string, extra: Partial<Torrent>): Torrent {
  return {
    hash: hashOf(c),
    name: `${c}-torrent`,
    state: 'stalledUP',
    progress: 1,
    dlspeed: 0,
    upspeed: 0,
    size: 1_000_000_000,
    eta: 8_640_000,
    category: 'movies',
    tags: '',
    added_on: now - 86_400 * 3,
    ratio: 1,
    save_path: '/downloads/movies/',
    tracker: 'https://tracker.example.test/announce',
    completion_on: now - 86_400,
    uploaded: 2_000_000_000,
    downloaded: 1_000_000_000,
    ...extra,
  };
}

const ALPHA = torrent('a', {
  name: 'Alpha.Movie.2024.1080p',
  state: 'downloading',
  progress: 0.42,
  dlspeed: 2_500_000,
  upspeed: 12_000,
  size: 4_000_000_000,
  eta: 600,
  ratio: 0.123,
  added_on: now - 3600,
  completion_on: -1,
});
const BRAVO = torrent('b', {
  name: 'Bravo.Show.S01E02',
  state: 'uploading',
  upspeed: 800_000,
  ratio: 1.5,
  category: 'tv',
  save_path: '/downloads/tv/',
  added_on: now - 7200,
});
const CHARLIE = torrent('c', {
  name: 'Charlie.Linux.ISO',
  state: 'stoppedDL',
  progress: 0.1,
  category: 'software',
  added_on: now - 86_400 * 10,
});
const DELTA = torrent('d', { name: 'Delta.Broken', state: 'error', progress: 0.3 });
const ECHO = torrent('e', {
  name: 'Echo.Fast.2023',
  state: 'downloading',
  progress: 0.05,
  dlspeed: 9_000_000,
  eta: 120,
  added_on: now - 86_400 * 20,
});
const FOXTROT = torrent('f', { name: 'Foxtrot.Check', state: 'checkingUP' });
const ALL = [ALPHA, BRAVO, CHARLIE, DELTA, ECHO, FOXTROT];

/**
 * A qBittorrent whose deltas the test hands out: rid 0 is the snapshot, every later poll takes
 * the next queued delta (or an empty one).
 */
function scriptedQbit(torrents: Torrent[] = ALL) {
  let rid = 0;
  const queue: Omit<MaindataDelta, 'rid'>[] = [];
  server.use(
    http.get('*/api/qbittorrent/api/v2/sync/maindata', ({ request }) => {
      rid += 1;
      if (new URL(request.url).searchParams.get('rid') === '0') {
        return HttpResponse.json({
          rid,
          full_update: true,
          torrents: Object.fromEntries(torrents.map((t) => [t.hash, t])),
          categories: {
            movies: { name: 'movies', savePath: '/downloads/movies' },
            tv: { name: 'tv', savePath: '/downloads/tv' },
            software: { name: 'software', savePath: '/downloads/software' },
          },
          tags: [],
          server_state: { dl_info_speed: 11_500_000, up_info_speed: 812_000 },
        } satisfies MaindataDelta);
      }
      return HttpResponse.json({ rid, ...queue.shift() });
    }),
  );
  return { push: (d: Omit<MaindataDelta, 'rid'>) => queue.push(d) };
}

/** Records the form body of each POST to `torrents/<action>`. */
function spyAction(action: string, status = 200) {
  const calls: Record<string, string>[] = [];
  server.use(
    http.post(`*/api/qbittorrent/api/v2/torrents/${action}`, async ({ request }) => {
      calls.push(Object.fromEntries(new URLSearchParams(await request.text())));
      return new HttpResponse(status === 200 ? '' : 'nope', { status });
    }),
  );
  return calls;
}

function renderApp(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createAppRouter({ history, queryClient });
  const view = render(<App router={router} />);
  const tick = () =>
    act(() => queryClient.refetchQueries({ queryKey: ['qbittorrent', 'maindata'] }));
  return { router, queryClient, tick, ...view };
}

beforeEach(() => {
  server.use(
    http.get('*/api/session', () => HttpResponse.json({ authenticated: false, mode: 'none' })),
    http.get('*/api/services', () => HttpResponse.json([ok('radarr'), ok('qbittorrent')])),
  );
});
afterEach(() => resetCommandRegistry());

const table = () => screen.findByRole('table', { name: 'Torrents' }, { timeout: 5000 });
const bodyRows = async () => within((await table()).querySelector('tbody')!).getAllByRole('row');
const rowOf = (name: string) => screen.getByText(name).closest('tr')!;
const names = async () =>
  (await bodyRows()).map((r) => r.querySelector('[data-col="name"]')!.textContent);

describe('/qbittorrent/torrents list', () => {
  test('shows name, state, size, progress, speeds, ETA, ratio and added per torrent', async () => {
    scriptedQbit();
    renderApp('/qbittorrent/torrents');
    expect(await screen.findByRole('heading', { name: 'Torrents' })).toBeInTheDocument();
    expect(await bodyRows()).toHaveLength(ALL.length);

    const a = within(rowOf(ALPHA.name));
    expect(a.getByText('Downloading')).toBeInTheDocument();
    expect(a.getByText(formatBytes(ALPHA.size))).toBeInTheDocument();
    expect(a.getByText('42%')).toBeInTheDocument();
    expect(a.getByTestId('progress-bar')).toBeInTheDocument();
    expect(a.getByText(formatSpeed(ALPHA.dlspeed))).toBeInTheDocument();
    expect(a.getByText(formatSpeed(ALPHA.upspeed))).toBeInTheDocument();
    expect(a.getByText('10m')).toBeInTheDocument();
    expect(a.getByText('0.12')).toBeInTheDocument();
    expect(a.getByText('1 hour ago')).toBeInTheDocument();

    // Idle speeds are a quiet dash; ∞ for never.
    const c = within(rowOf(CHARLIE.name));
    expect(c.getByText('Paused')).toBeInTheDocument();
    expect(c.getAllByText('—')).toHaveLength(2);
    expect(c.getByText('∞')).toBeInTheDocument();
    expect(within(rowOf(BRAVO.name)).getByText('Seeding')).toBeInTheDocument();
    expect(within(rowOf(DELTA.name)).getByText('Error')).toBeInTheDocument();
  });

  test('state tabs show counts and filter through the URL', async () => {
    scriptedQbit();
    const { router } = renderApp('/qbittorrent/torrents');
    await table();
    const tab = (name: string) => screen.getByRole('radio', { name });
    for (const name of [
      'All 6',
      'Downloading 2',
      'Seeding 1',
      'Paused 1',
      'Checking 1',
      'Error 1',
    ]) {
      expect(tab(name)).toBeInTheDocument();
    }
    expect(screen.getByRole('radiogroup', { name: 'State' })).toHaveTextContent('Downloading2');

    await userEvent.setup().click(tab('Downloading 2'));
    await waitFor(() => expect(router.state.location.search).toEqual({ state: 'downloading' }));
    await waitFor(async () => expect(await bodyRows()).toHaveLength(2));
  });

  test('category and text filters come from the URL', async () => {
    scriptedQbit();
    renderApp('/qbittorrent/torrents?category=movies&q=fast');
    await waitFor(async () => expect(await names()).toEqual([ECHO.name]));
  });

  test('/ focuses the name filter and typing filters the list', async () => {
    scriptedQbit();
    const { router } = renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('/');
    const input = screen.getByRole('searchbox', { name: 'Filter torrents' });
    expect(input).toHaveFocus();
    await user.keyboard('bravo');
    await waitFor(async () => expect(await names()).toEqual([BRAVO.name]));
    await waitFor(() => expect(router.state.location.search).toEqual({ q: 'bravo' }));
    await user.keyboard('{Escape}');
    expect(input).toHaveValue('');
  });

  test('/ does nothing while the category list is open', async () => {
    scriptedQbit();
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Category/ }));
    await screen.findByRole('listbox');
    await user.keyboard('/');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole('searchbox', { name: 'Filter torrents' })).not.toHaveFocus();
  });

  test('defaults to newest first; clicking Down sorts by download speed', async () => {
    scriptedQbit();
    const { router } = renderApp('/qbittorrent/torrents');
    await table();
    expect((await names())[0]).toBe(ALPHA.name);
    await userEvent.setup().click(screen.getByRole('button', { name: /^Down/ }));
    await waitFor(() => expect(router.state.location.search).toEqual({ sort: 'dlspeed' }));
    await waitFor(async () => expect((await names()).slice(0, 2)).toEqual([ECHO.name, ALPHA.name]));
  });

  test('a delta updates the row in place: same node, focus kept', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j');
    const row = rowOf(ALPHA.name);
    expect(row).toHaveFocus();
    const other = rowOf(BRAVO.name);

    qbit.push({ torrents: { [ALPHA.hash]: { progress: 0.5, dlspeed: 3_100_000 } } });
    await tick();
    await waitFor(() => expect(within(row).getByText('50%')).toBeInTheDocument());
    expect(within(row).getByText(formatSpeed(3_100_000))).toBeInTheDocument();
    expect(rowOf(ALPHA.name)).toBe(row);
    expect(rowOf(BRAVO.name)).toBe(other);
    expect(row).toHaveFocus();
  });

  test('a removed torrent disappears', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents');
    await table();
    qbit.push({ torrents_removed: [BRAVO.hash] });
    await tick();
    await waitFor(() => expect(screen.queryByText(BRAVO.name)).not.toBeInTheDocument());
    expect(await bodyRows()).toHaveLength(ALL.length - 1);
  });

  test('is not found under another service', async () => {
    const { router } = renderApp('/radarr/torrents');
    const notFound = () =>
      router.state.matches.some(
        (m) => m.status === 'notFound' || (m.error as { isNotFound?: boolean })?.isNotFound,
      );
    await waitFor(() => expect(notFound()).toBe(true));
    expect(screen.queryByRole('table', { name: 'Torrents' })).not.toBeInTheDocument();
  });
});

describe('stable order while interacting', () => {
  test('a focused row keeps its place when a tick would re-sort it', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents?sort=dlspeed');
    await table();
    const before = await names();
    expect(before.slice(0, 2)).toEqual([ECHO.name, ALPHA.name]);
    const row = rowOf(ALPHA.name);
    act(() => row.focus());

    qbit.push({ torrents: { [ALPHA.hash]: { dlspeed: 20_000_000 } } });
    await tick();
    await waitFor(() => expect(within(row).getByText(formatSpeed(20_000_000))).toBeInTheDocument());
    expect(await names()).toEqual(before);
    expect(document.activeElement).toBe(row);
  });

  test('once focus leaves the list, the rows re-sort', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents?sort=dlspeed');
    await table();
    act(() => rowOf(ALPHA.name).focus());
    qbit.push({ torrents: { [ALPHA.hash]: { dlspeed: 20_000_000 } } });
    await tick();
    await waitFor(() => expect(screen.getByText(formatSpeed(20_000_000))).toBeInTheDocument());
    expect((await names())[0]).toBe(ECHO.name);

    await userEvent.setup().click(screen.getByRole('searchbox', { name: 'Filter torrents' }));
    await tick();
    await waitFor(async () => expect((await names()).slice(0, 2)).toEqual([ALPHA.name, ECHO.name]));
  });
});

describe('tracker privacy', () => {
  test.each([
    ['an announce URL', 'https://t.example.test/abc123passkey/announce', 't.example.test'],
    ['an unparseable tracker string', 'not a url abc123passkey', '—'],
  ])('the drawer never renders %s, only its host', async (_label, tracker, shown) => {
    scriptedQbit([{ ...ALPHA, tracker }]);
    renderApp('/qbittorrent/torrents');
    await table();
    await userEvent.setup().click(screen.getByText(ALPHA.name));
    const drawer = await screen.findByRole('dialog', { name: ALPHA.name });
    const row = within(drawer).getByText('Tracker').closest('div')!;
    expect(within(row as HTMLElement).getByText(shown)).toBeInTheDocument();
    expect(document.body.outerHTML).not.toContain('abc123passkey');
  });
});

describe('torrent drawer', () => {
  test('Enter opens General info, which follows live ticks', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j');
    await user.keyboard('{Enter}');
    const drawer = await screen.findByRole('dialog', { name: ALPHA.name });
    const d = within(drawer);
    expect(d.getByText('/downloads/movies/')).toBeInTheDocument();
    expect(d.getByText('tracker.example.test')).toBeInTheDocument();
    expect(d.getByText(ALPHA.hash)).toBeInTheDocument();
    expect(d.getByRole('button', { name: 'Copy hash' })).toBeInTheDocument();
    expect(d.getByText('Not yet')).toBeInTheDocument();

    qbit.push({ torrents: { [ALPHA.hash]: { ratio: 0.5, uploaded: 2_000_000_000 } } });
    await tick();
    await waitFor(() => expect(d.getByText('0.50')).toBeInTheDocument());
    expect(d.getByText(formatBytes(2_000_000_000))).toBeInTheDocument();
  });

  test('clicking a row opens it; removal while open shows a quiet removed state', async () => {
    const qbit = scriptedQbit();
    const { tick } = renderApp('/qbittorrent/torrents');
    await table();
    await userEvent.setup().click(screen.getByText(BRAVO.name));
    const drawer = await screen.findByRole('dialog', { name: BRAVO.name });
    qbit.push({ torrents_removed: [BRAVO.hash] });
    await tick();
    expect(await within(drawer).findByText('This torrent was removed')).toBeInTheDocument();
  });
});

describe('torrent commands', () => {
  test('registers Pause/Resume and Delete', async () => {
    scriptedQbit();
    renderApp('/qbittorrent/torrents');
    await table();
    const titles = getCommands().map((c) => c.title);
    expect(titles).toEqual(
      expect.arrayContaining(['Torrent: Pause/Resume', 'Torrent: Delete…', 'Torrents: Filter']),
    );
  });

  test('p stops a running torrent and starts a stopped one, with toasts', async () => {
    scriptedQbit();
    const stops = spyAction('stop');
    const starts = spyAction('start');
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j');
    expect(rowOf(ALPHA.name)).toHaveFocus();
    await user.keyboard('p');
    await waitFor(() => expect(stops).toEqual([{ hashes: ALPHA.hash }]));
    expect(await screen.findByText('Torrent paused')).toBeInTheDocument();

    rowOf(CHARLIE.name).focus();
    await user.keyboard('p');
    await waitFor(() => expect(starts).toEqual([{ hashes: CHARLIE.hash }]));
    expect(await screen.findByText('Torrent resumed')).toBeInTheDocument();
  });

  test('a second p while the first action is in flight is ignored', async () => {
    scriptedQbit();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let stops = 0;
    server.use(
      http.post('*/api/qbittorrent/api/v2/torrents/stop', async () => {
        stops += 1;
        await held;
        return new HttpResponse('');
      }),
    );
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j');
    await user.keyboard('p');
    await waitFor(() => expect(stops).toBe(1));
    await user.keyboard('p');
    await new Promise((r) => setTimeout(r, 100));
    release();
    await new Promise((r) => setTimeout(r, 50));
    expect(stops).toBe(1);
  });

  test('p does nothing while typing in the filter', async () => {
    scriptedQbit();
    const stops = spyAction('stop');
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j/p');
    expect(screen.getByRole('searchbox', { name: 'Filter torrents' })).toHaveValue('p');
    expect(stops).toEqual([]);
  });

  test('a failed action shows an error toast', async () => {
    scriptedQbit();
    spyAction('stop', 500);
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('jp');
    expect(await screen.findByText('Couldn’t pause torrent')).toBeInTheDocument();
  });

  test('Backspace asks before deleting; files are kept unless chosen', async () => {
    scriptedQbit();
    const deletes = spyAction('delete');
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    await user.keyboard('j{Backspace}');
    const dialog = await screen.findByRole('alertdialog');
    const files = within(dialog).getByRole('checkbox', { name: 'Also delete files' });
    expect(files).not.toBeChecked();
    expect(dialog).toHaveTextContent(ALPHA.name);
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deletes).toEqual([{ hashes: ALPHA.hash, deleteFiles: 'false' }]));
    expect(await screen.findByText('Torrent deleted')).toBeInTheDocument();
  });

  test('Also delete files warns that it is permanent and sends deleteFiles=true', async () => {
    scriptedQbit();
    const deletes = spyAction('delete');
    renderApp('/qbittorrent/torrents');
    await table();
    const user = userEvent.setup();
    rowOf(CHARLIE.name).focus();
    await user.keyboard('{Delete}');
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Also delete files' }));
    expect(dialog).toHaveTextContent(/permanently/i);
    await user.click(within(dialog).getByRole('button', { name: /Delete/ }));
    await waitFor(() => expect(deletes).toEqual([{ hashes: CHARLIE.hash, deleteFiles: 'true' }]));
  });
});

describe('DeleteTorrentDialog', () => {
  test('every open starts with files kept, however it was last closed', async () => {
    const user = userEvent.setup();
    const props = { torrent: ALPHA, onOpenChange: () => {}, onConfirm: () => {} };
    const { rerender } = render(<DeleteTorrentDialog {...props} open />);
    const box = () => screen.getByRole('checkbox', { name: 'Also delete files' });
    await user.click(box());
    expect(box()).toBeChecked();
    // Closed by its owner, not through the dialog's own onOpenChange.
    rerender(<DeleteTorrentDialog {...props} open={false} />);
    rerender(<DeleteTorrentDialog {...props} open />);
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(box()).not.toBeChecked();
  });
});
