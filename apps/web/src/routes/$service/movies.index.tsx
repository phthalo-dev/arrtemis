import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import {
  Button,
  Checkbox,
  EmptyState,
  Icon,
  IconButton,
  Menu,
  Popover,
  SegmentedControl,
  toast,
} from '@var-ui/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterCommands } from '../../commands/registry.js';
import {
  ADDED_WITHIN,
  applyFilters,
  parseFilters,
  serializeFilters,
  sortMovies,
  type Filter,
  type MovieSort,
  type SortDir,
} from '../../radarr/movieFilters.js';
import { MovieGrid } from '../../radarr/MovieGrid.js';
import {
  MOVIE_COLUMNS,
  MovieTable,
  MovieTableSkeleton,
  STATUS_LABEL,
  type MovieColumn,
} from '../../radarr/MovieTable.js';
import {
  canonicalSearch,
  defaultDir,
  FROM_MOVIE_LIST,
  peekListReturnFocus,
  resolveSearch,
  setListReturnFocus,
  useMovieViewPrefs,
  validateMoviesSearch,
  type MoviesSearch,
} from '../../radarr/movieView.js';
import { useMovies, useQualityProfiles, useTags, type Movie } from '../../radarr/queries.js';
import * as ms from '../../radarr/styles.js';
import { movieStatus, type StatusKey } from '../../radarr/status.js';
import { FilterBar, type FilterClause, type FilterField } from '../../ui/FilterBar.js';
import { GridIcon, ListIcon, PlusIcon, SlidersIcon, SortIcon } from '../../ui/icons.js';
import { PageHeader } from '../../ui/PageHeader.js';
import { dot, dotColor } from '../../ui/styles.js';
import { isIdle, useListKeyboard } from '../../ui/useListKeyboard.js';

export const Route = createFileRoute('/$service/movies/')({
  validateSearch: validateMoviesSearch,
  beforeLoad: ({ context }) => {
    if (context.service !== 'radarr') throw notFound();
  },
  // No loader: the data hooks are gated on the service status and fetch on mount.
  component: MoviesPage,
});

// TODO(queue): fill from the Radarr queue once there is a queue hook. Until then queued movies
// read as missing.
const NO_QUEUE = new Set<number>();
const filterCtx = { queuedIds: NO_QUEUE };
const statusOf = (m: Movie): StatusKey => movieStatus(m, NO_QUEUE);

const SORT_LABEL: Record<MovieSort, string> = {
  title: 'Title',
  year: 'Year',
  added: 'Date added',
  size: 'Size',
  status: 'Status',
};

const STATUS_ORDER: StatusKey[] = ['missing', 'queued', 'unmonitored', 'error', 'ok'];
const YEAR_PRESETS: { label: string; values: [string, string] }[] = [
  { label: '2020s', values: ['2020', '2029'] },
  { label: '2010s', values: ['2010', '2019'] },
  { label: '2000s', values: ['2000', '2009'] },
  { label: '1990s', values: ['1990', '1999'] },
  { label: '1980s', values: ['1980', '1989'] },
  { label: 'Before 1980', values: ['', '1979'] },
];

const comingSoon = () =>
  toast({ title: 'Coming in Phase 1', description: 'Adding movies isn’t built yet.' });

function MoviesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [prefs, setPrefs] = useMovieViewPrefs();

  // The URL is the only source of view, sort and filters; defaults fill what it leaves out.
  const { view, sort, dir, f } = resolveSearch(search);
  const filters = useMemo(() => parseFilters(f), [f]);

  const latest = useRef({ view, sort, dir, f });
  latest.current = { view, sort, dir, f };
  const update = useCallback(
    (patch: MoviesSearch) => {
      void navigate({ search: canonicalSearch({ ...latest.current, ...patch }), replace: true });
    },
    [navigate],
  );

  // The text query filters as you type; the URL catches up a moment later.
  const urlQuery = filters.find((c) => c.field === 'q')?.values[0] ?? '';
  const [query, setQuery] = useState(urlQuery);
  useEffect(() => {
    setQuery((q) => (q.trim() === urlQuery ? q : urlQuery));
  }, [urlQuery]);
  useEffect(() => {
    const q = query.trim();
    if (q === urlQuery) return;
    const id = setTimeout(() => {
      const rest = filters.filter((c) => c.field !== 'q');
      const next = serializeFilters(q ? [...rest, { field: 'q', values: [q] }] : rest);
      update({ f: next || undefined });
    }, 200);
    return () => clearTimeout(id);
  }, [query, urlQuery, filters, update]);

  const chips = useMemo(() => filters.filter((c) => c.field !== 'q'), [filters]);
  const setChips = (next: FilterClause[]) => {
    const q = query.trim();
    const all = [...(next as Filter[]), ...(q ? [{ field: 'q', values: [q] } as Filter] : [])];
    update({ f: serializeFilters(all) || undefined });
  };

  const movies = useMovies();
  const profiles = useQualityProfiles();
  const tags = useTags();

  const profileNames = useMemo(
    () => new Map((profiles.data ?? []).map((p) => [p.id, p.name ?? ''])),
    [profiles.data],
  );
  const profileName = useCallback(
    (id: number | undefined) => profileNames.get(id) ?? '—',
    [profileNames],
  );

  const applied = useMemo(() => {
    const q = query.trim();
    return q ? [...chips, { field: 'q', values: [q] } as Filter] : (chips as Filter[]);
  }, [chips, query]);
  const visible = useMemo(
    () => sortMovies(applyFilters(movies.data ?? [], applied, filterCtx), sort, dir, filterCtx),
    [movies.data, applied, sort, dir],
  );

  const fields = useMemo(
    (): FilterField[] => [
      {
        id: 'status',
        label: 'Status',
        type: 'select',
        multiple: true,
        options: STATUS_ORDER.map((k) => ({
          value: k,
          label: STATUS_LABEL[k],
          icon: <span className={`${dot} ${dotColor[k]}`} aria-hidden="true" />,
        })),
      },
      {
        id: 'monitored',
        label: 'Monitored',
        type: 'select',
        options: [
          { value: 'true', label: 'Monitored' },
          { value: 'false', label: 'Not monitored' },
        ],
      },
      {
        id: 'profile',
        label: 'Quality profile',
        type: 'select',
        multiple: true,
        options: (profiles.data ?? []).map((p) => ({ value: String(p.id), label: p.name ?? '' })),
      },
      {
        id: 'tag',
        label: 'Tag',
        type: 'select',
        multiple: true,
        options: (tags.data ?? []).map((t) => ({ value: String(t.id), label: t.label ?? '' })),
      },
      { id: 'year', label: 'Year', type: 'range', presets: YEAR_PRESETS, pattern: /^\d{4}$/ },
      {
        id: 'added',
        label: 'Added',
        type: 'select',
        options: ADDED_WITHIN.map((d) => ({ value: d, label: `Last ${d} days` })),
      },
    ],
    [profiles.data, tags.data],
  );

  const navigateToMovie = useCallback(
    (m: Movie) =>
      void navigate({
        to: '/$service/movies/$movieId',
        params: { service: 'radarr', movieId: String(m.id) },
        state: FROM_MOVIE_LIST,
      }),
    [navigate],
  );
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const list = useListKeyboard({
    count: visible.length,
    getKey: (i) => String(visible[i]?.id),
    onOpen: (i) => {
      const m = visibleRef.current[i];
      if (m) navigateToMovie(m);
    },
    layout: view,
    commands: { group: 'Movies', noun: 'movie' },
  });

  // Back from a movie's page: focus its row again (scroll is already restored), once the rows
  // are there. A first visit takes no focus.
  const [returnTo, setReturnTo] = useState(peekListReturnFocus);
  useEffect(() => setListReturnFocus(null), []);
  const { focusIndex } = list;
  useEffect(() => {
    if (returnTo === null || !movies.data) return;
    setReturnTo(null);
    const i = visibleRef.current.findIndex((m) => String(m.id) === returnTo);
    if (i >= 0) focusIndex(i, { scroll: false });
  }, [returnTo, movies.data, focusIndex]);

  const setSort = useCallback((s: MovieSort, d: SortDir) => update({ sort: s, dir: d }), [update]);

  const filterInput = useRef<HTMLInputElement>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const toggleView = useCallback(
    () => update({ view: latest.current.view === 'grid' ? 'list' : 'grid' }),
    [update],
  );

  useRegisterCommands(
    [
      {
        id: 'movies:filter',
        title: 'Movies: Filter',
        group: 'Movies',
        keywords: ['search', 'find'],
        shortcut: '/',
        when: isIdle,
        run: () => {
          filterInput.current?.focus();
          filterInput.current?.select();
        },
      },
      {
        id: 'movies:view',
        title: 'Movies: Toggle grid/list',
        group: 'Movies',
        keywords: ['posters', 'table', 'view'],
        shortcut: 'v',
        when: isIdle,
        run: toggleView,
      },
      {
        id: 'movies:sort',
        title: 'Movies: Sort by…',
        group: 'Movies',
        keywords: ['order'],
        run: () => setSortOpen(true),
      },
      {
        id: 'movies:add',
        title: 'Movies: Add movie',
        group: 'Movies',
        keywords: ['new', 'search'],
        run: comingSoon,
      },
    ],
    [toggleView],
  );

  const total = movies.data?.length;
  const filtered = applied.length > 0;

  let body;
  if (movies.isError) {
    body = (
      <EmptyState
        className={ms.empty}
        title="Couldn’t load movies"
        description="Radarr didn’t answer. It may be restarting."
        action={
          <Button size="sm" onClick={() => void movies.refetch()}>
            Retry
          </Button>
        }
      />
    );
  } else if (!movies.data) {
    body = <MovieTableSkeleton />;
  } else if (movies.data.length === 0) {
    body = (
      <EmptyState
        className={ms.empty}
        headingLevel={2}
        title="No movies yet"
        description="Add a movie and Radarr will look for it."
        action={
          <Button size="sm" appearance="solid" onClick={comingSoon}>
            Add movie
          </Button>
        }
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        className={ms.empty}
        headingLevel={2}
        title="No movies match"
        description="Try fewer filters, or a different search."
        action={
          <Button
            size="sm"
            onClick={() => {
              setQuery('');
              update({ f: undefined });
            }}
          >
            Clear filters
          </Button>
        }
      />
    );
  } else if (view === 'grid') {
    body = (
      <MovieGrid
        movies={visible}
        statusOf={statusOf}
        onOpen={navigateToMovie}
        getItemProps={list.getItemProps}
        containerProps={list.containerProps}
      />
    );
  } else {
    body = (
      <MovieTable
        movies={visible}
        statusOf={statusOf}
        profileName={profileName}
        columns={prefs.columns}
        density={prefs.density}
        sort={sort}
        dir={dir}
        onSortChange={setSort}
        onOpen={navigateToMovie}
        getItemProps={list.getItemProps}
        containerProps={list.containerProps}
      />
    );
  }

  return (
    <div className={ms.page}>
      <div className={ms.header}>
        <PageHeader
          title="Movies"
          count={total}
          actions={
            <Button size="sm" appearance="ghost" onClick={comingSoon}>
              <Icon size="sm">
                <PlusIcon />
              </Icon>
              Add movie
            </Button>
          }
        >
          <FilterBar
            label="Filter movies"
            placeholder="Filter by title…"
            fields={fields}
            value={chips}
            onChange={setChips}
            query={query}
            onQueryChange={setQuery}
            inputRef={filterInput}
            endContent={
              <div className={ms.toolbarEnd}>
                {filtered && total !== undefined && (
                  <span className={`${ms.muted} ${ms.tabular}`} aria-live="polite">
                    {visible.length} of {total}
                  </span>
                )}
                <SortMenu
                  sort={sort}
                  dir={dir}
                  open={sortOpen}
                  onOpenChange={setSortOpen}
                  onChange={setSort}
                />
                <SegmentedControl
                  aria-label="View"
                  size="sm"
                  layout="icon"
                  value={view}
                  onValueChange={(v) => v && update({ view: v as 'list' | 'grid' })}
                  options={[
                    { value: 'list', label: 'List', icon: <ListIcon />, 'aria-label': 'List' },
                    { value: 'grid', label: 'Grid', icon: <GridIcon />, 'aria-label': 'Grid' },
                  ]}
                />
                <ViewOptions
                  disabled={view === 'grid'}
                  density={prefs.density}
                  columns={prefs.columns}
                  onDensityChange={(density) => setPrefs({ density })}
                  onColumnsChange={(columns) => setPrefs({ columns })}
                />
              </div>
            }
          />
        </PageHeader>
      </div>
      {body}
    </div>
  );
}

function SortMenu({
  sort,
  dir,
  open,
  onOpenChange,
  onChange,
}: {
  sort: MovieSort;
  dir: SortDir;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (sort: MovieSort, dir: SortDir) => void;
}) {
  return (
    <>
      <Menu
        open={open}
        onOpenChange={(next) => onOpenChange(next)}
        value={sort}
        onValueChange={(v) => {
          if (!v) return;
          const next = v as MovieSort;
          onChange(next, next === sort ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir(next));
        }}
      >
        <Menu.Trigger>
          <Button size="sm" appearance="ghost" aria-label={`Sort by ${SORT_LABEL[sort]}`}>
            <Icon size="sm">
              <SortIcon />
            </Icon>
            {SORT_LABEL[sort]}
          </Button>
        </Menu.Trigger>
        <Menu.Popup aria-label="Sort by" placement="bottom end">
          {(Object.keys(SORT_LABEL) as MovieSort[]).map((k) => (
            <Menu.Item key={k} id={k}>
              {SORT_LABEL[k]}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu>
      <IconButton
        size="sm"
        appearance="ghost"
        aria-label={dir === 'asc' ? 'Ascending' : 'Descending'}
        icon={dir === 'asc' ? 'arrowUp' : 'arrowDown'}
        onClick={() => onChange(sort, dir === 'asc' ? 'desc' : 'asc')}
      />
    </>
  );
}

function ViewOptions({
  disabled,
  density,
  columns,
  onDensityChange,
  onColumnsChange,
}: {
  disabled: boolean;
  density: 'compact' | 'comfortable';
  columns: MovieColumn[];
  onDensityChange: (d: 'compact' | 'comfortable') => void;
  onColumnsChange: (c: MovieColumn[]) => void;
}) {
  return (
    <Popover>
      <Popover.Trigger>
        <IconButton
          size="sm"
          appearance="ghost"
          aria-label="View options"
          icon={<SlidersIcon />}
          disabled={disabled}
        />
      </Popover.Trigger>
      <Popover.Popup placement="bottom end" aria-label="View options">
        <div className={ms.viewOptions}>
          <div>
            <h3 className={ms.viewOptionsHeading}>Density</h3>
            <SegmentedControl
              aria-label="Density"
              size="sm"
              fullWidth
              value={density}
              onValueChange={(v) => v && onDensityChange(v as 'compact' | 'comfortable')}
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'comfortable', label: 'Comfortable' },
              ]}
            />
          </div>
          <div>
            <h3 className={ms.viewOptionsHeading}>Columns</h3>
            <div className={ms.viewOptionsColumns}>
              {MOVIE_COLUMNS.map((c) => (
                <Checkbox
                  key={c.id}
                  size="sm"
                  checked={columns.includes(c.id)}
                  onCheckedChange={(on) =>
                    onColumnsChange(on ? [...columns, c.id] : columns.filter((x) => x !== c.id))
                  }
                >
                  {c.label}
                </Checkbox>
              ))}
            </div>
          </div>
        </div>
      </Popover.Popup>
    </Popover>
  );
}
