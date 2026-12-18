import type { Torrent } from '@arrtemis/qbit-client';
import { Skeleton, Table } from '@var-ui/react';
import { memo, type FocusEventHandler, type KeyboardEventHandler, type Ref } from 'react';
import * as ls from '../ui/listStyles.js';
import { formatBytes, formatEta, formatRelativeDate, formatSpeed } from '../ui/format.js';
import { StatusDot } from '../ui/StatusDot.js';
import { dotColor } from '../ui/styles.js';
import type { ListItemProps } from '../ui/useListKeyboard.js';
import * as s from './styles.js';
import { GROUP_TONE, stateLabel, torrentGroup } from './torrentState.js';
import { defaultDir, type SortDir, type TorrentSort } from './torrentView.js';

interface Column {
  id: string;
  label: string;
  width?: string;
  sort?: TorrentSort;
  end?: boolean;
}

/** Fixed widths: with `layout="fixed"` and tabular digits, live numbers never move a column. */
const COLUMNS: Column[] = [
  { id: 'state', label: 'State', width: '7.5rem' },
  { id: 'name', label: 'Name', sort: 'name' },
  { id: 'size', label: 'Size', width: '5.5rem', sort: 'size', end: true },
  { id: 'progress', label: 'Progress', width: '9rem', sort: 'progress' },
  { id: 'dlspeed', label: 'Down', width: '6.5rem', sort: 'dlspeed', end: true },
  { id: 'upspeed', label: 'Up', width: '6.5rem', sort: 'upspeed', end: true },
  { id: 'eta', label: 'ETA', width: '4.75rem', sort: 'eta', end: true },
  { id: 'ratio', label: 'Ratio', width: '4rem', end: true },
  { id: 'added', label: 'Added', width: '7.5rem', sort: 'added', end: true },
];

const pct = (p: number) => `${Math.floor(Math.max(0, Math.min(1, p)) * 100 + 1e-9)}%`;

export const formatRatio = (r: unknown) =>
  typeof r === 'number' && Number.isFinite(r) && r >= 0 ? r.toFixed(2) : '—';

export const isoFromEpoch = (s: unknown) =>
  typeof s === 'number' && s > 0 ? new Date(s * 1000).toISOString() : undefined;

export interface TorrentListProps {
  torrents: readonly Torrent[];
  sort: TorrentSort;
  dir: SortDir;
  onSortChange: (sort: TorrentSort, dir: SortDir) => void;
  onOpen: (torrent: Torrent) => void;
  getItemProps: (index: number) => ListItemProps;
  containerProps: {
    ref: Ref<HTMLElement>;
    onKeyDown: KeyboardEventHandler<HTMLElement>;
    onFocus: FocusEventHandler<HTMLElement>;
    onBlur: FocusEventHandler<HTMLElement>;
  };
}

/**
 * The torrent table. Rows are memoized and keyed by hash; `mergeMaindata` keeps the object of
 * every torrent a delta didn't touch, so a tick re-renders only the rows whose torrent changed,
 * and each keeps its DOM node (and focus).
 */
export const TorrentList = memo(function TorrentList({
  torrents,
  sort,
  dir,
  onSortChange,
  onOpen,
  getItemProps,
  containerProps,
}: TorrentListProps) {
  const { ref, ...bodyHandlers } = containerProps;
  const direction = (key: TorrentSort) =>
    sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const toggle = (key: TorrentSort) =>
    onSortChange(key, sort === key ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir(key));

  return (
    <Table
      aria-label="Torrents"
      className={`${ls.scroller} ${ls.table}`}
      density="compact"
      layout="fixed"
    >
      <Table.Header>
        <Table.Row>
          {COLUMNS.map((c) => (
            <Table.Column
              key={c.id}
              width={c.width}
              align={c.end ? 'end' : 'start'}
              allowsSorting={!!c.sort}
              sortDirection={c.sort ? direction(c.sort) : 'none'}
              onSort={c.sort ? () => toggle(c.sort!) : undefined}
            >
              {c.label}
            </Table.Column>
          ))}
        </Table.Row>
      </Table.Header>
      <Table.Body ref={ref as Ref<HTMLTableSectionElement>} {...bodyHandlers}>
        {torrents.map((t, index) => (
          <TorrentRow
            key={t.hash}
            torrent={t}
            index={index}
            onOpen={onOpen}
            getItemProps={getItemProps}
          />
        ))}
      </Table.Body>
    </Table>
  );
});

const Dash = () => <span className={ls.muted}>—</span>;

const TorrentRow = memo(function TorrentRow({
  torrent: t,
  index,
  onOpen,
  getItemProps,
}: {
  torrent: Torrent;
  index: number;
  onOpen: (torrent: Torrent) => void;
  getItemProps: (index: number) => ListItemProps;
}) {
  const tone = GROUP_TONE[torrentGroup(t.state)];
  const added = isoFromEpoch(t.added_on);
  return (
    <Table.Row className={`${ls.row} ${s.row}`} onClick={() => onOpen(t)} {...getItemProps(index)}>
      <Table.Cell>
        <StatusDot status={tone} label={stateLabel(t.state)} />
      </Table.Cell>
      <Table.Cell data-col="name">
        <span className={`${ls.ellipsis} ${s.name}`} title={t.name}>
          {t.name}
        </span>
      </Table.Cell>
      <Table.Cell align="end">
        <span className={`${s.num} ${ls.muted}`}>{formatBytes(t.size)}</span>
      </Table.Cell>
      <Table.Cell>
        <Progress value={t.progress} tone={tone} />
      </Table.Cell>
      <Table.Cell align="end">
        {t.dlspeed > 0 ? <span className={s.num}>{formatSpeed(t.dlspeed)}</span> : <Dash />}
      </Table.Cell>
      <Table.Cell align="end">
        {t.upspeed > 0 ? <span className={s.num}>{formatSpeed(t.upspeed)}</span> : <Dash />}
      </Table.Cell>
      <Table.Cell align="end">
        <span className={`${s.num} ${ls.muted}`}>{formatEta(t.eta)}</span>
      </Table.Cell>
      <Table.Cell align="end">
        <span className={`${s.num} ${ls.muted}`}>{formatRatio(t.ratio)}</span>
      </Table.Cell>
      <Table.Cell align="end">
        <span
          className={`${s.num} ${ls.muted}`}
          title={added ? new Date(added).toLocaleString() : undefined}
        >
          {added ? formatRelativeDate(added) : '—'}
        </span>
      </Table.Cell>
    </Table.Row>
  );
});

/** A thin bar in the torrent's status colour, and the percent in a fixed-width slot. */
export function Progress({ value, tone }: { value: number; tone: keyof typeof dotColor }) {
  const complete = value >= 1;
  return (
    <span className={s.progress}>
      <span className={`${s.track} ${complete ? s.done : ''}`} aria-hidden="true">
        <span
          className={`${s.fill} ${dotColor[tone]}`}
          style={{ width: pct(value) }}
          data-testid="progress-bar"
        />
      </span>
      <span className={s.percent}>{pct(value)}</span>
    </span>
  );
}

/** Placeholder rows until the first snapshot arrives. */
export function TorrentListSkeleton({ rows = 16 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading torrents">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={ls.skeletonRow} style={{ height: '32px' }}>
          <Skeleton style={{ width: '5rem', height: '0.6rem' }} />
          <Skeleton style={{ width: `${30 + ((i * 37) % 30)}%`, height: '0.6rem' }} />
          <Skeleton style={{ width: '6rem', height: '0.6rem', marginInlineStart: 'auto' }} />
          <Skeleton style={{ width: '4rem', height: '0.6rem' }} />
          <Skeleton style={{ width: '4rem', height: '0.6rem' }} />
        </div>
      ))}
    </div>
  );
}
