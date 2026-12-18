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

/** Remembered per app in localStorage; the URL wins for view, sort and filters. */
export interface MovieViewPrefs extends MoviesSearch {
  density: Density;
  columns: MovieColumn[];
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

function read(): MovieViewPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEW_STORAGE_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    const columns = Array.isArray(raw.columns)
      ? ALL_COLUMNS.filter((c) => (raw.columns as unknown[]).includes(c))
      : ALL_COLUMNS;
    return {
      ...validateMoviesSearch(raw),
      density: raw.density === 'comfortable' ? 'comfortable' : 'compact',
      columns,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** The stored view preferences and a setter that merges and persists a change. */
export function useMovieViewPrefs(): [MovieViewPrefs, (patch: Partial<MovieViewPrefs>) => void] {
  const [prefs, setPrefs] = useState(read);
  const update = useCallback((patch: Partial<MovieViewPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(VIEW_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage full or blocked: the preference lasts for this visit only.
      }
      return next;
    });
  }, []);
  return [prefs, update];
}
