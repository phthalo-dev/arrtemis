import type { Torrent } from '@arrtemis/qbit-client';
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { Button, EmptyState, SearchInput, SegmentedControl, Select } from '@var-ui/react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { addShortcut } from '../../commands/useShortcut.js';
import { useRegisterCommands } from '../../commands/registry.js';
import { useQbitMaindata } from '../../live/useQbitMaindata.js';
import * as s from '../../qbittorrent/styles.js';
import { DeleteTorrentDialog, TorrentDrawer } from '../../qbittorrent/TorrentDrawer.js';
import { TorrentList, TorrentListSkeleton } from '../../qbittorrent/TorrentList.js';
import {
  GROUP_LABEL,
  STATE_TABS,
  torrentGroup,
  type StateTab,
} from '../../qbittorrent/torrentState.js';
import {
  canonicalSearch,
  countByTab,
  filterTorrents,
  resolveSearch,
  sortTorrents,
  stableOrder,
  validateTorrentsSearch,
  type SortDir,
  type TorrentSort,
  type TorrentsSearch,
} from '../../qbittorrent/torrentView.js';
import { useTorrentActions } from '../../qbittorrent/useTorrentActions.js';
import * as ls from '../../ui/listStyles.js';
import { formatSpeed } from '../../ui/format.js';
import { PageHeader } from '../../ui/PageHeader.js';
import { isIdle, useListKeyboard } from '../../ui/useListKeyboard.js';

export const Route = createFileRoute('/$service/torrents')({
  validateSearch: validateTorrentsSearch,
  beforeLoad: ({ context }) => {
    if (context.service !== 'qbittorrent') throw notFound();
  },
  // No loader: the maindata poll is gated on the service status and starts on mount.
  component: TorrentsPage,
});

/** The category Select's "no filter" value; real category names never reach the URL as `*`. */
const ALL_CATEGORIES = '*';

/** The row that has focus, if focus is on a row of this list. */
const focusedRowKey = () =>
  document.activeElement?.closest?.('[data-list-index]')?.getAttribute('data-key') ?? null;

/**
 * Whether focus is on a row of the list. A blur is checked a moment later, so a node the browser
 * blurred in passing (and the list re-focused) or a switch to another window doesn't count.
 */
function useRowFocus(): boolean {
  const [focused, setFocused] = useState(() => focusedRowKey() !== null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => setFocused(focusedRowKey() !== null);
    const onOut = () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 0);
    };
    document.addEventListener('focusin', sync);
    document.addEventListener('focusout', onOut);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', sync);
      document.removeEventListener('focusout', onOut);
    };
  }, []);
  return focused;
}

function TorrentsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const view = resolveSearch(search);
  const { state, category, sort, dir } = view;

  const latest = useRef(search);
  latest.current = search;
  const update = useCallback(
    (patch: TorrentsSearch) => {
      void navigate({ search: canonicalSearch({ ...latest.current, ...patch }), replace: true });
    },
    [navigate],
  );

  // The name filter applies as you type; the URL catches up a moment later.
  const urlQuery = view.q;
  const [query, setQuery] = useState(urlQuery);
  useEffect(() => {
    setQuery((q) => (q.trim() === urlQuery ? q : urlQuery));
  }, [urlQuery]);
  useEffect(() => {
    const q = query.trim();
    if (q === urlQuery) return;
    const id = setTimeout(() => update({ q: q || undefined }), 200);
    return () => clearTimeout(id);
  }, [query, urlQuery, update]);

  const maindata = useQbitMaindata();
  const all = maindata.data?.torrents;
  const torrents = useMemo(() => (all ? Object.values(all) : []), [all]);
  const matching = useMemo(
    () => filterTorrents(torrents, { category, q: query }),
    [torrents, category, query],
  );
  const counts = useMemo(() => countByTab(matching), [matching]);
  const sorted = useMemo(
    () =>
      sortTorrents(
        state === 'all' ? matching : matching.filter((t) => torrentGroup(t.state) === state),
        sort,
        dir,
      ),
    [matching, state, sort, dir],
  );
  const categories = useMemo(
    () =>
      [
        ...new Set([
          ...Object.keys(maindata.data?.categories ?? {}),
          ...(category ? [category] : []),
        ]),
      ].sort((a, b) => a.localeCompare(b)),
    [maindata.data?.categories, category],
  );

  // The drawer and the delete confirm follow a hash, so live ticks (and removal) show through.
  const [openHash, setOpenHash] = useState<string | null>(null);
  const [drawerName, setDrawerName] = useState('');
  const [deleteHash, setDeleteHash] = useState<string | null>(null);
  const drawerTorrent = openHash ? all?.[openHash] : undefined;
  const deleteTorrent = deleteHash ? all?.[deleteHash] : undefined;

  const openTorrent = useCallback((t: Torrent) => {
    setOpenHash(t.hash);
    setDrawerName(t.name);
  }, []);
  useEffect(() => {
    if (drawerTorrent) setDrawerName(drawerTorrent.name);
  }, [drawerTorrent]);

  // While the user works with a row (focus on it, its drawer or confirm open) the order holds
  // still: a live sort column would otherwise move the row under them, and a moved node loses
  // DOM focus in real browsers. A new sort, filter or tab re-sorts fully.
  const rowFocused = useRowFocus();
  const frozen = rowFocused || openHash !== null || deleteHash !== null;
  const viewKey = `${state}|${category ?? ''}|${query}|${sort}|${dir}`;
  const order = useRef({ keys: [] as string[], view: viewKey });
  const visible = useMemo(() => {
    const prev = order.current.view === viewKey ? order.current.keys : [];
    const keys = stableOrder(
      prev,
      sorted.map((t) => t.hash),
      frozen,
    );
    order.current = { keys, view: viewKey };
    const byHash = new Map(sorted.map((t) => [t.hash, t]));
    return keys.map((k) => byHash.get(k)!);
  }, [sorted, frozen, viewKey]);

  const actions = useTorrentActions();
  const confirmDelete = useCallback(
    (t: Torrent, deleteFiles: boolean) =>
      actions.remove(t, deleteFiles, () => setOpenHash((h) => (h === t.hash ? null : h))),
    [actions],
  );

  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const list = useListKeyboard({
    count: visible.length,
    getKey: (i) => visible[i]?.hash ?? '',
    onOpen: (i) => {
      const t = visibleRef.current[i];
      if (t) openTorrent(t);
    },
    commands: { group: 'Torrents', noun: 'torrent' },
  });

  // Commands act on the focused row; from the palette (which holds focus), the last one focused.
  const lastFocused = visible[list.focusedIndex]?.hash ?? null;
  const target = useRef({ all, lastFocused });
  target.current = { all, lastFocused };
  const focusedTorrent = () => {
    const hash = focusedRowKey() ?? target.current.lastFocused;
    return hash ? target.current.all?.[hash] : undefined;
  };
  const onRow = () => isIdle() && focusedRowKey() !== null;
  const run = useRef({ toggle: actions.toggle, askDelete: setDeleteHash });
  run.current = { toggle: actions.toggle, askDelete: setDeleteHash };
  const toggleFocused = () => {
    const t = focusedTorrent();
    if (t) run.current.toggle(t);
  };
  const deleteFocused = () => {
    const t = focusedTorrent();
    if (t) run.current.askDelete(t.hash);
  };

  const filterInput = useRef<HTMLInputElement>(null);
  useRegisterCommands(
    [
      {
        id: 'torrents:filter',
        title: 'Torrents: Filter',
        group: 'Torrents',
        keywords: ['search', 'find'],
        shortcut: '/',
        when: isIdle,
        run: () => {
          filterInput.current?.focus();
          filterInput.current?.select();
        },
      },
      {
        id: 'torrent:toggle',
        title: 'Torrent: Pause/Resume',
        group: 'Torrents',
        keywords: ['stop', 'start', 'pause', 'resume'],
        shortcut: 'p',
        when: onRow,
        run: toggleFocused,
      },
      {
        id: 'torrent:delete',
        title: 'Torrent: Delete…',
        group: 'Torrents',
        keywords: ['remove'],
        shortcut: 'backspace',
        when: onRow,
        run: deleteFocused,
      },
    ],
    [],
  );
  // Forward-delete does the same as Backspace (⌫ is "delete" on a Mac keyboard).
  useEffect(() => addShortcut('delete', deleteFocused, onRow), []);

  const onQueryKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (query) setQuery('');
    else e.currentTarget.blur();
  };

  const setSort = useCallback(
    (s: TorrentSort, d: SortDir) => update({ sort: s, dir: d }),
    [update],
  );
  const clearFilters = () => {
    setQuery('');
    update({ state: undefined, category: undefined, q: undefined });
  };

  const total = torrents.length;
  const filtered = state !== 'all' || !!category || !!query.trim();
  const server = maindata.data?.server_state;

  let body;
  if (maindata.isError && !maindata.data) {
    body = (
      <EmptyState
        className={ls.empty}
        title="Couldn’t load torrents"
        description="qBittorrent didn’t answer. It may be restarting."
        action={
          <Button size="sm" onClick={() => void maindata.refetch()}>
            Retry
          </Button>
        }
      />
    );
  } else if (!maindata.data) {
    body = <TorrentListSkeleton />;
  } else if (total === 0) {
    body = (
      <EmptyState
        className={ls.empty}
        headingLevel={2}
        title="No torrents"
        description="Torrents added in qBittorrent, or sent by Radarr and Sonarr, show up here."
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        className={ls.empty}
        headingLevel={2}
        title="No torrents match"
        description="Try another state or category, or a different search."
        action={
          <Button size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        }
      />
    );
  } else {
    body = (
      <TorrentList
        torrents={visible}
        sort={sort}
        dir={dir}
        onSortChange={setSort}
        onOpen={openTorrent}
        getItemProps={list.getItemProps}
        containerProps={list.containerProps}
      />
    );
  }

  return (
    <div className={ls.page}>
      <div className={ls.header}>
        <PageHeader
          title="Torrents"
          count={maindata.data ? total : undefined}
          actions={
            server ? (
              <div className={s.speeds} aria-label="Transfer speed">
                <Speed arrow="↓" label="Download" bps={server.dl_info_speed} />
                <Speed arrow="↑" label="Upload" bps={server.up_info_speed} />
              </div>
            ) : undefined
          }
        >
          <div className={s.toolbar}>
            <SegmentedControl
              aria-label="State"
              size="sm"
              className={s.tabs}
              value={state}
              onValueChange={(v) =>
                v && update({ state: v === 'all' ? undefined : (v as TorrentsSearch['state']) })
              }
              options={STATE_TABS.map((tab: StateTab) => ({
                value: tab,
                'aria-label': `${GROUP_LABEL[tab]} ${counts[tab]}`,
                label: (
                  <span className={s.tabLabel}>
                    {GROUP_LABEL[tab]}
                    <span className={s.tabCount}>{counts[tab]}</span>
                  </span>
                ),
              }))}
            />
            <Select
              aria-label="Category"
              size="sm"
              className={s.category}
              value={category ?? ALL_CATEGORIES}
              onValueChange={(v) => update({ category: v && v !== ALL_CATEGORIES ? v : undefined })}
              options={[
                { value: ALL_CATEGORIES, label: 'All categories' },
                ...categories.map((c) => ({ value: c, label: c })),
              ]}
            />
            <SearchInput
              ref={filterInput}
              className={s.search}
              size="sm"
              aria-label="Filter torrents"
              placeholder="Filter by name…"
              value={query}
              onValueChange={setQuery}
              onKeyDown={onQueryKeyDown}
              autoComplete="off"
              spellCheck={false}
            />
            {filtered && maindata.data && (
              <span className={`${ls.muted} ${ls.tabular} ${ls.toolbarEnd}`} aria-live="polite">
                {visible.length} of {total}
              </span>
            )}
          </div>
        </PageHeader>
      </div>
      {body}
      <TorrentDrawer
        torrent={drawerTorrent}
        name={drawerName}
        open={openHash !== null}
        onOpenChange={(open) => !open && setOpenHash(null)}
        onToggle={actions.toggle}
        onDelete={(t) => setDeleteHash(t.hash)}
      />
      <DeleteTorrentDialog
        torrent={deleteTorrent}
        open={deleteHash !== null}
        onOpenChange={(open) => !open && setDeleteHash(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function Speed({ arrow, label, bps }: { arrow: string; label: string; bps: unknown }) {
  const value = typeof bps === 'number' ? formatSpeed(bps) : '—';
  return (
    <span className={s.speed} title={`${label} speed`}>
      <span className={s.speedArrow} aria-hidden="true">
        {arrow}
      </span>
      <span aria-label={`${label} ${value}`}>{value}</span>
    </span>
  );
}
