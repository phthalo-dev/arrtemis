import type { FilterClause } from '../ui/FilterBar.js';
import type { Movie } from './queries.js';
import { movieStatus, type StatusKey } from './status.js';

/**
 * The movie list's filters, sort and their compact URL form.
 *
 * `f` is a comma-separated list of `field:value` clauses; a field with several values (any of)
 * joins them with `|`. Year is a range `min-max` with either end open. The free-text query is
 * URI-encoded, so it may contain any character:
 *
 *   status:missing|unmonitored,profile:2,tag:4|7,monitored:true,year:1990-,added:30,q:heat
 */
export type MovieFilterField = 'status' | 'monitored' | 'profile' | 'tag' | 'year' | 'added' | 'q';
export type Filter = FilterClause & { field: MovieFilterField };

export type MovieSort = 'title' | 'year' | 'added' | 'size' | 'status';
export type SortDir = 'asc' | 'desc';
export const MOVIE_SORTS: readonly MovieSort[] = ['title', 'year', 'added', 'size', 'status'];

export const STATUS_KEYS: readonly StatusKey[] = [
  'ok',
  'missing',
  'queued',
  'unmonitored',
  'error',
];
export const ADDED_WITHIN = ['7', '30', '90'] as const;

export interface FilterContext {
  /** Movie ids in the download queue. */
  queuedIds: Set<number>;
  now?: Date;
}

const isId = (v: string) => /^[1-9]\d{0,9}$/.test(v);

/** Validates one clause's raw values; `undefined` drops the whole clause. */
const validators: Record<MovieFilterField, (raw: string) => string[] | undefined> = {
  status: (raw) => anyOf(raw, (v) => (STATUS_KEYS as readonly string[]).includes(v)),
  monitored: (raw) => (raw === 'true' || raw === 'false' ? [raw] : undefined),
  profile: (raw) => anyOf(raw, isId),
  tag: (raw) => anyOf(raw, isId),
  year: (raw) => {
    const m = /^(\d{4})?-(\d{4})?$/.exec(raw);
    if (!m || (!m[1] && !m[2])) return undefined;
    const [min = '', max = ''] = [m[1], m[2]];
    if (min && max && Number(min) > Number(max)) return undefined;
    return [min, max];
  },
  added: (raw) => ((ADDED_WITHIN as readonly string[]).includes(raw) ? [raw] : undefined),
  q: (raw) => {
    try {
      const text = decodeURIComponent(raw).trim();
      return text ? [text] : undefined;
    } catch {
      return undefined;
    }
  },
};

function anyOf(raw: string, valid: (v: string) => boolean): string[] | undefined {
  const values = [...new Set(raw.split('|').filter(valid))];
  return values.length ? values : undefined;
}

const isField = (f: string): f is MovieFilterField => Object.hasOwn(validators, f);

/** Parses `f`; unknown fields, invalid values and repeated fields are dropped silently. */
export function parseFilters(f?: string): Filter[] {
  if (!f) return [];
  const out: Filter[] = [];
  for (const part of f.split(',')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const field = part.slice(0, i);
    if (!isField(field) || out.some((c) => c.field === field)) continue;
    const values = validators[field](part.slice(i + 1));
    if (values) out.push({ field, values });
  }
  return out;
}

export function serializeFilters(filters: readonly Filter[]): string {
  return filters
    .filter((c) => c.values.some((v) => v !== ''))
    .map(({ field, values }) => {
      if (field === 'year') return `year:${values[0] ?? ''}-${values[1] ?? ''}`;
      if (field === 'q') return `q:${encodeURIComponent(values[0] ?? '')}`;
      return `${field}:${values.join('|')}`;
    })
    .join(',');
}

/** Lower-case, accents stripped, so `amelie` finds `Amélie`. */
export const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

function matches(movie: Movie, clause: Filter, ctx: FilterContext): boolean {
  const { values } = clause;
  switch (clause.field) {
    case 'status':
      return values.includes(movieStatus(movie, ctx.queuedIds));
    case 'monitored':
      return String(!!movie.monitored) === values[0];
    case 'profile':
      return values.includes(String(movie.qualityProfileId));
    case 'tag':
      return (movie.tags ?? []).some((t) => values.includes(String(t)));
    case 'year': {
      const [min, max] = values;
      const y = movie.year ?? 0;
      return (!min || y >= Number(min)) && (!max || y <= Number(max));
    }
    case 'added': {
      const added = Date.parse(movie.added ?? '');
      if (Number.isNaN(added)) return false;
      const now = (ctx.now ?? new Date()).getTime();
      return now - added <= Number(values[0]) * 86_400_000;
    }
    case 'q': {
      const q = fold(values[0] ?? '');
      return [movie.title, movie.originalTitle].some((t) => t && fold(t).includes(q));
    }
  }
}

/** Movies matching every clause (clauses AND; values within a clause OR). */
export function applyFilters(
  movies: readonly Movie[],
  filters: readonly Filter[],
  ctx: FilterContext,
): Movie[] {
  if (!filters.length) return [...movies];
  return movies.filter((m) => filters.every((c) => matches(m, c, ctx)));
}

/** Attention first: what is broken or wanted sorts before what is done. */
const STATUS_RANK: Record<StatusKey, number> = {
  error: 0,
  queued: 1,
  missing: 2,
  unmonitored: 3,
  ok: 4,
};

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const titleKey = (m: Movie) => m.sortTitle || m.title || '';

/** Sorts by `sort`, then by title so equal keys keep a stable, readable order. */
export function sortMovies(
  movies: readonly Movie[],
  sort: MovieSort,
  dir: SortDir,
  ctx: FilterContext,
): Movie[] {
  const sign = dir === 'asc' ? 1 : -1;
  const value = (m: Movie): number => {
    switch (sort) {
      case 'year':
        return m.year ?? 0;
      case 'added':
        return Date.parse(m.added ?? '') || 0;
      case 'size':
        return m.sizeOnDisk ?? 0;
      case 'status':
        return STATUS_RANK[movieStatus(m, ctx.queuedIds)];
      case 'title':
        return 0;
    }
  };
  return [...movies].sort((a, b) => {
    const primary = sort === 'title' ? 0 : value(a) - value(b);
    return sign * (primary || collator.compare(titleKey(a), titleKey(b)));
  });
}
