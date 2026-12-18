import type { HistoryState } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { MOVIE_SORTS, type MovieSort, type SortDir } from './movieFilters.js';
import type { Density, MovieColumn } from './MovieTable.js';

export type MovieViewMode = 'list' | 'grid';

/** The URL's search params: the shareable state of the list. */
export interface MoviesSearch {
  view?: MovieViewMode;
  sort?: MovieSort;
  dir?: SortDir;
  f?: string;
}

/**
 * Remembered per app in localStorage: display preferences only. View, sort and filters live in
 * the URL alone, so a bare `/radarr/movies` always means the default list and a copied link
 * shows exactly what its sender saw.
 */
export interface MovieViewPrefs {
  density: Density;
  columns: MovieColumn[];
}

export const DEFAULT_VIEW: MovieViewMode = 'list';
export const DEFAULT_SORT: MovieSort = 'title';
/** Years, sizes and dates read newest/largest first; title and status A→Z / attention first. */
export const defaultDir = (s: MovieSort): SortDir =>
  s === 'title' || s === 'status' ? 'asc' : 'desc';

/** The effective list state: the URL's values, defaults for what it leaves out. */
export function resolveSearch(search: MoviesSearch) {
  const sort = search.sort ?? DEFAULT_SORT;
  return {
    view: search.view ?? DEFAULT_VIEW,
    sort,
    dir: search.dir ?? defaultDir(sort),
    f: search.f,
  };
}

/** Search params with every default left out, so URLs stay short and canonical. */
export function canonicalSearch(state: MoviesSearch): MoviesSearch {
  const { view, sort, dir, f } = resolveSearch(state);
  const out: MoviesSearch = {};
  if (view !== DEFAULT_VIEW) out.view = view;
  if (sort !== DEFAULT_SORT) out.sort = sort;
  if (dir !== defaultDir(sort)) out.dir = dir;
  if (f) out.f = f;
  return out;
}

export const VIEW_STORAGE_KEY = 'arrtemis:view:radarr:movies';
const ALL_COLUMNS: MovieColumn[] = ['status', 'year', 'profile', 'size', 'added'];
export const DEFAULT_PREFS: MovieViewPrefs = { density: 'compact', columns: ALL_COLUMNS };

const isView = (v: unknown): v is MovieViewMode => v === 'list' || v === 'grid';
const isSort = (v: unknown): v is MovieSort => MOVIE_SORTS.includes(v as MovieSort);
const isDir = (v: unknown): v is SortDir => v === 'asc' || v === 'desc';

/** `validateSearch`: unknown or invalid params are dropped, never trusted. */
export function validateMoviesSearch(search: Record<string, unknown>): MoviesSearch {
  return {
    view: isView(search.view) ? search.view : undefined,
    sort: isSort(search.sort) ? search.sort : undefined,
    dir: isDir(search.dir) ? search.dir : undefined,
    f: typeof search.f === 'string' && search.f ? search.f : undefined,
  };
}

/** Reads stored prefs; anything else stored under the key (older view/sort/filters) is ignored. */
export function readMovieViewPrefs(): MovieViewPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    const columns = Array.isArray(raw.columns)
      ? ALL_COLUMNS.filter((c) => (raw.columns as unknown[]).includes(c))
      : ALL_COLUMNS;
    return {
      density: raw.density === 'comfortable' ? 'comfortable' : 'compact',
      columns,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** The stored view preferences and a setter that merges and persists a change. */
export function useMovieViewPrefs(): [MovieViewPrefs, (patch: Partial<MovieViewPrefs>) => void] {
  const [prefs, setPrefs] = useState(readMovieViewPrefs);
  const update = useCallback((patch: Partial<MovieViewPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        const stored: MovieViewPrefs = { density: next.density, columns: next.columns };
        localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(stored));
      } catch {
        // Storage full or blocked: the preference lasts for this visit only.
      }
      return next;
    });
  }, []);
  return [prefs, update];
}

/**
 * History state for a list → detail navigation. The detail page's Esc then goes back to the
 * list entry, which still holds the list's view, sort and filters. (Cast because TanStack's
 * `HistoryState` is an empty interface in `@tanstack/history`, which this package can't augment.)
 */
export const FROM_MOVIE_LIST = { fromMovieList: true } as unknown as HistoryState;

/** Whether this history entry was opened from the movie list. */
export const openedFromMovieList = (state: HistoryState): boolean =>
  (state as { fromMovieList?: unknown }).fromMovieList === true;

/**
 * The movie whose detail page just went back to the list, so the list can put keyboard focus
 * back on its row (and `j`/`k` carry on from there). Set by the detail page's Back; the list
 * reads it once when it mounts. Module state rather than history state: going back can't write
 * to the entry it returns to.
 */
let returnToMovie: string | null = null;
export const setListReturnFocus = (movieId: string | null) => {
  returnToMovie = movieId;
};
export const peekListReturnFocus = () => returnToMovie;
