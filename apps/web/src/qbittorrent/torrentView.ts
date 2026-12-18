import type { Torrent } from '@arrtemis/qbit-client';
import { STATE_TABS, torrentGroup, type StateTab } from './torrentState.js';

export const TORRENT_SORTS = [
  'name',
  'size',
  'progress',
  'dlspeed',
  'upspeed',
  'eta',
  'added',
] as const;
export type TorrentSort = (typeof TORRENT_SORTS)[number];
export type SortDir = 'asc' | 'desc';
export type StateFilter = Exclude<StateTab, 'all'>;

/**
 * The URL's search params, the only source of the list's view state. Defaults are left out, so
 * a bare `/qbittorrent/torrents` is the default list and a copied link shows what its sender saw.
 */
export interface TorrentsSearch {
  state?: StateFilter;
  category?: string;
  q?: string;
  sort?: TorrentSort;
  dir?: SortDir;
}

export const DEFAULT_SORT: TorrentSort = 'added';
/** Names read A→Z and ETAs soonest first; sizes, speeds, progress and dates largest first. */
export const defaultDir = (s: TorrentSort): SortDir =>
  s === 'name' || s === 'eta' ? 'asc' : 'desc';

const isState = (v: unknown): v is StateFilter => v !== 'all' && STATE_TABS.includes(v as StateTab);
const isSort = (v: unknown): v is TorrentSort => TORRENT_SORTS.includes(v as TorrentSort);
const isDir = (v: unknown): v is SortDir => v === 'asc' || v === 'desc';
const nonEmpty = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);

/** `validateSearch`: unknown or invalid params are dropped, never trusted. */
export function validateTorrentsSearch(search: Record<string, unknown>): TorrentsSearch {
  return {
    state: isState(search.state) ? search.state : undefined,
    category: nonEmpty(search.category),
    // TanStack parses `q=2024` as a number; a query is always text.
    q: nonEmpty(typeof search.q === 'number' ? String(search.q) : search.q),
    sort: isSort(search.sort) ? search.sort : undefined,
    dir: isDir(search.dir) ? search.dir : undefined,
  };
}

/** The effective view: the URL's values, defaults for what it leaves out. */
export function resolveSearch(search: TorrentsSearch) {
  const sort = search.sort ?? DEFAULT_SORT;
  return {
    state: search.state ?? ('all' as StateTab),
    category: search.category,
    q: search.q ?? '',
    sort,
    dir: search.dir ?? defaultDir(sort),
  };
}

/** Search params with every default left out. */
export function canonicalSearch(state: TorrentsSearch): TorrentsSearch {
  const { state: tab, category, q, sort, dir } = resolveSearch(state);
  const out: TorrentsSearch = {};
  if (tab !== 'all') out.state = tab;
  if (category) out.category = category;
  if (q.trim()) out.q = q.trim();
  if (sort !== DEFAULT_SORT) out.sort = sort;
  if (dir !== defaultDir(sort)) out.dir = dir;
  return out;
}

/** Release names use dots and underscores for spaces; match words either way. */
const words = (s: string) => s.toLowerCase().replace(/[._-]+/g, ' ');

/** Category and name filters: what the state tabs then count and split. */
export function filterTorrents(
  torrents: readonly Torrent[],
  { category, q }: { category?: string | undefined; q: string },
): Torrent[] {
  const terms = words(q).split(/\s+/).filter(Boolean);
  return torrents.filter(
    (t) =>
      (!category || t.category === category) &&
      (terms.length === 0 || terms.every((term) => words(t.name).includes(term))),
  );
}

export function countByTab(torrents: readonly Torrent[]): Record<StateTab, number> {
  const counts = Object.fromEntries(STATE_TABS.map((s) => [s, 0])) as Record<StateTab, number>;
  counts.all = torrents.length;
  for (const t of torrents) {
    const g = torrentGroup(t.state);
    if (g in counts) counts[g as StateTab] += 1;
  }
  return counts;
}

const VALUE: Record<Exclude<TorrentSort, 'name'>, (t: Torrent) => number> = {
  size: (t) => t.size,
  progress: (t) => t.progress,
  dlspeed: (t) => t.dlspeed,
  upspeed: (t) => t.upspeed,
  eta: (t) => t.eta,
  added: (t) => t.added_on,
};

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Sorted copy; ties fall back to name, then hash, so equal rows never swap between ticks. */
export function sortTorrents(torrents: readonly Torrent[], sort: TorrentSort, dir: SortDir) {
  const sign = dir === 'asc' ? 1 : -1;
  const byName = (a: Torrent, b: Torrent) =>
    collator.compare(a.name, b.name) || (a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0);
  if (sort === 'name') return [...torrents].sort((a, b) => sign * byName(a, b));
  const value = VALUE[sort];
  return [...torrents].sort((a, b) => sign * (value(a) - value(b)) || byName(a, b));
}

/**
 * The display order while the user is working with the list. Unfrozen, it is the sorted order.
 * Frozen (a row has focus, or the drawer or a confirm is open), rows already shown keep their
 * places, new ones go to the end and removed ones drop out, so a live sort column (speeds, ETA,
 * progress) never moves the row under the user. Values still update in place.
 */
export function stableOrder(
  prevKeys: readonly string[],
  sortedKeys: readonly string[],
  frozen: boolean,
): string[] {
  if (!frozen) return [...sortedKeys];
  const present = new Set(sortedKeys);
  const kept = prevKeys.filter((k) => present.has(k));
  const shown = new Set(kept);
  return [...kept, ...sortedKeys.filter((k) => !shown.has(k))];
}
