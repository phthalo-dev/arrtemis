import { Link } from '@tanstack/react-router';
import { Skeleton, Table } from '@var-ui/react';
import {
  memo,
  useMemo,
  type FocusEventHandler,
  type KeyboardEventHandler,
  type MouseEvent,
  type Ref,
} from 'react';
import { formatBytes, formatRelativeDate } from '../ui/format.js';
import { StatusDot } from '../ui/StatusDot.js';
import type { ListItemProps } from '../ui/useListKeyboard.js';
import type { MovieSort, SortDir } from './movieFilters.js';
import { defaultDir, FROM_MOVIE_LIST } from './movieView.js';
import type { Movie } from './queries.js';
import type { StatusKey } from './status.js';
import * as s from './styles.js';

export type MovieColumn = 'status' | 'year' | 'profile' | 'size' | 'added';
export type Density = 'compact' | 'comfortable';

/** Every optional column in display order, with its header and width. Title always shows. */
export const MOVIE_COLUMNS: { id: MovieColumn; label: string; width: string; sort?: MovieSort }[] =
  [
    { id: 'status', label: 'Status', width: '7.5rem', sort: 'status' },
    { id: 'year', label: 'Year', width: '4.5rem', sort: 'year' },
    { id: 'profile', label: 'Quality profile', width: '9rem' },
    { id: 'size', label: 'Size', width: '5.5rem', sort: 'size' },
    { id: 'added', label: 'Added', width: '7.5rem', sort: 'added' },
  ];

export const STATUS_LABEL: Record<StatusKey, string> = {
  ok: 'Downloaded',
  missing: 'Missing',
  queued: 'Queued',
  unmonitored: 'Unmonitored',
  error: 'Error',
};

export interface MovieTableProps {
  movies: readonly Movie[];
  statusOf: (movie: Movie) => StatusKey;
  profileName: (id: number | undefined) => string;
  columns: readonly MovieColumn[];
  density: Density;
  sort: MovieSort;
  dir: SortDir;
  onSortChange: (sort: MovieSort, dir: SortDir) => void;
  onOpen: (movie: Movie) => void;
  getItemProps: (index: number) => ListItemProps;
  containerProps: {
    ref: Ref<HTMLElement>;
    onKeyDown: KeyboardEventHandler<HTMLElement>;
    onFocus: FocusEventHandler<HTMLElement>;
    onBlur: FocusEventHandler<HTMLElement>;
  };
}

/**
 * The movie list. Rows are memoized and keyed by movie id: moving focus touches no row's props,
 * and a refetch re-renders only the rows whose movie changed, keeping the focused row's DOM node.
 */
export const MovieTable = memo(function MovieTable({
  movies,
  statusOf,
  profileName,
  columns,
  density,
  sort,
  dir,
  onSortChange,
  onOpen,
  getItemProps,
  containerProps,
}: MovieTableProps) {
  // Status leads (a dot is easiest to scan at the edge), then title, then the rest.
  const statusCol = columns.includes('status') ? MOVIE_COLUMNS[0] : undefined;
  const rest = useMemo(
    () => MOVIE_COLUMNS.filter((c) => c.id !== 'status' && columns.includes(c.id)),
    [columns],
  );
  const direction = (key: MovieSort) =>
    sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const toggle = (key: MovieSort) =>
    onSortChange(key, sort === key ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir(key));
  const { ref, ...bodyHandlers } = containerProps;

  return (
    <Table
      aria-label="Movies"
      className={`${s.scroller} ${s.table}`}
      density="compact"
      layout="fixed"
    >
      <Table.Header>
        <Table.Row>
          {statusCol && <ColumnHead col={statusCol} direction={direction} toggle={toggle} />}
          <Table.Column
            allowsSorting
            sortDirection={direction('title')}
            onSort={() => toggle('title')}
          >
            Title
          </Table.Column>
          {rest.map((c) => (
            <ColumnHead key={c.id} col={c} direction={direction} toggle={toggle} />
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body ref={ref as Ref<HTMLTableSectionElement>} {...bodyHandlers}>
        {movies.map((movie, index) => (
          <MovieRow
            key={movie.id}
            movie={movie}
            index={index}
            status={statusOf(movie)}
            profile={profileName(movie.qualityProfileId)}
            showStatus={!!statusCol}
            columns={rest}
            density={density}
            onOpen={onOpen}
            getItemProps={getItemProps}
          />
        ))}
      </Table.Body>
    </Table>
  );
});

function ColumnHead({
  col,
  direction,
  toggle,
}: {
  col: (typeof MOVIE_COLUMNS)[number];
  direction: (key: MovieSort) => 'ascending' | 'descending' | 'none';
  toggle: (key: MovieSort) => void;
}) {
  const end = col.id === 'size';
  return (
    <Table.Column
      width={col.width}
      align={end ? 'end' : 'start'}
      allowsSorting={!!col.sort}
      sortDirection={col.sort ? direction(col.sort) : 'none'}
      onSort={col.sort ? () => toggle(col.sort!) : undefined}
    >
      {col.label}
    </Table.Column>
  );
}

const MovieRow = memo(function MovieRow({
  movie,
  index,
  status,
  profile,
  showStatus,
  columns,
  density,
  onOpen,
  getItemProps,
}: {
  movie: Movie;
  index: number;
  status: StatusKey;
  profile: string;
  showStatus: boolean;
  columns: readonly (typeof MOVIE_COLUMNS)[number][];
  density: Density;
  onOpen: (movie: Movie) => void;
  getItemProps: (index: number) => ListItemProps;
}) {
  const title = movie.title ?? '';
  const onClick = (e: MouseEvent) => {
    // The title link navigates by itself (and keeps ⌘-click for a new tab).
    if ((e.target as Element).closest('a')) return;
    onOpen(movie);
  };
  const cell = (id: MovieColumn) => {
    switch (id) {
      case 'status':
        return <StatusDot status={status} label={STATUS_LABEL[status]} />;
      case 'year':
        return <span className={`${s.tabular} ${s.muted}`}>{movie.year || '—'}</span>;
      case 'profile':
        return <span className={`${s.ellipsis} ${s.muted}`}>{profile}</span>;
      case 'size':
        return movie.sizeOnDisk ? (
          <span className={s.tabular}>{formatBytes(movie.sizeOnDisk)}</span>
        ) : (
          <span className={s.muted}>—</span>
        );
      case 'added': {
        const date = movie.added ? new Date(movie.added) : undefined;
        return (
          <span
            className={`${s.tabular} ${s.muted}`}
            title={date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString() : undefined}
          >
            {movie.added ? formatRelativeDate(movie.added) : '—'}
          </span>
        );
      }
    }
  };
  const titleCell = (
    <Table.Cell key="title" className={s.titleCell}>
      <Link
        to="/$service/movies/$movieId"
        params={{ service: 'radarr', movieId: String(movie.id) }}
        state={FROM_MOVIE_LIST}
        className={`${s.ellipsis} ${s.titleLink}`}
        title={title}
        tabIndex={-1}
      >
        {title}
      </Link>
    </Table.Cell>
  );
  return (
    <Table.Row
      className={`${s.row} ${s.rowHeight[density]}`}
      onClick={onClick}
      {...getItemProps(index)}
    >
      {showStatus && <Table.Cell>{cell('status')}</Table.Cell>}
      {titleCell}
      {columns.map((c) => (
        <Table.Cell key={c.id} align={c.id === 'size' ? 'end' : 'start'}>
          {cell(c.id)}
        </Table.Cell>
      ))}
    </Table.Row>
  );
});

/** Placeholder rows while the library loads. */
export function MovieTableSkeleton({ rows = 14 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading movies">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={s.skeletonRow}>
          <Skeleton style={{ width: '5rem', height: '0.6rem' }} />
          <Skeleton style={{ width: `${28 + ((i * 37) % 30)}%`, height: '0.6rem' }} />
          <Skeleton style={{ width: '2.5rem', height: '0.6rem', marginInlineStart: 'auto' }} />
          <Skeleton style={{ width: '4rem', height: '0.6rem' }} />
        </div>
      ))}
    </div>
  );
}
