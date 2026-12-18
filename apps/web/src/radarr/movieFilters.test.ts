import { describe, expect, test } from 'vitest';
import {
  applyFilters,
  parseFilters,
  serializeFilters,
  sortMovies,
  type Filter,
} from './movieFilters.js';
import type { Movie } from './queries.js';

const NOW = new Date('2026-12-01T12:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();

const movie = (over: Partial<Movie> & { id: number }): Movie => ({
  title: `Movie ${over.id}`,
  sortTitle: `movie ${over.id}`,
  year: 2000,
  monitored: true,
  hasFile: true,
  qualityProfileId: 1,
  tags: [],
  added: daysAgo(400),
  sizeOnDisk: 1_000,
  ...over,
});

const library: Movie[] = [
  movie({ id: 1, title: 'Heat', sortTitle: 'heat', year: 1995, tags: [4], added: daysAgo(3) }),
  movie({ id: 2, title: 'Alien', sortTitle: 'alien', year: 1979, hasFile: false }),
  movie({
    id: 3,
    title: 'Brazil',
    sortTitle: 'brazil',
    year: 1985,
    monitored: false,
    hasFile: false,
  }),
  movie({
    id: 4,
    title: 'Amélie',
    sortTitle: 'amelie',
    year: 2001,
    qualityProfileId: 2,
    tags: [7],
    added: daysAgo(20),
  }),
  movie({
    id: 5,
    title: '星降る夜の物語',
    sortTitle: '星降る夜の物語',
    year: 2026,
    qualityProfileId: 3,
    tags: [4, 7],
    added: daysAgo(60),
  }),
];
const ctx = { queuedIds: new Set<number>(), now: NOW };
const ids = (filters: Filter[]) => applyFilters(library, filters, ctx).map((m) => m.id);

describe('parseFilters / serializeFilters', () => {
  test('round-trips every field', () => {
    const filters: Filter[] = [
      { field: 'status', values: ['missing', 'unmonitored'] },
      { field: 'monitored', values: ['true'] },
      { field: 'profile', values: ['2'] },
      { field: 'tag', values: ['4', '7'] },
      { field: 'year', values: ['1990', '2000'] },
      { field: 'added', values: ['30'] },
      { field: 'q', values: ['heat, la: 1995 | 100%'] },
    ];
    const f = serializeFilters(filters);
    expect(f).toContain('status:missing|unmonitored,monitored:true,profile:2,tag:4|7');
    expect(parseFilters(f)).toEqual(filters);
  });

  test('open-ended year ranges round-trip', () => {
    const filters: Filter[] = [{ field: 'year', values: ['', '1980'] }];
    expect(serializeFilters(filters)).toBe('year:-1980');
    expect(parseFilters('year:-1980')).toEqual(filters);
    expect(parseFilters('year:2010-')).toEqual([{ field: 'year', values: ['2010', ''] }]);
  });

  test.each([
    [undefined],
    [''],
    ['%%%'],
    ['status:'],
    ['bogus:1'],
    [':missing'],
    ['status:nope'],
    ['monitored:maybe'],
    ['profile:x'],
    ['profile:-1'],
    ['year:abc'],
    ['year:-'],
    ['year:2000-1990'],
    ['added:5'],
    ['q:%E0%A4%A'],
    ['q:'],
  ])('garbage %j parses to []', (f) => {
    expect(parseFilters(f)).toEqual([]);
  });

  test('keeps the valid parts of a partly bad list', () => {
    expect(parseFilters('status:missing|nope,bogus:1,tag:4|x|7,status:ok')).toEqual([
      { field: 'status', values: ['missing'] },
      { field: 'tag', values: ['4', '7'] },
    ]);
  });
});

describe('applyFilters', () => {
  test('no filters keeps everything', () => {
    expect(ids([])).toEqual([1, 2, 3, 4, 5]);
  });
  test('status (any of)', () => {
    expect(ids([{ field: 'status', values: ['missing'] }])).toEqual([2]);
    expect(ids([{ field: 'status', values: ['missing', 'unmonitored'] }])).toEqual([2, 3]);
    const queued = applyFilters(library, [{ field: 'status', values: ['queued'] }], {
      ...ctx,
      queuedIds: new Set([2]),
    });
    expect(queued.map((m) => m.id)).toEqual([2]);
  });
  test('monitored', () => {
    expect(ids([{ field: 'monitored', values: ['false'] }])).toEqual([3]);
    expect(ids([{ field: 'monitored', values: ['true'] }])).toEqual([1, 2, 4, 5]);
  });
  test('quality profile (any of)', () => {
    expect(ids([{ field: 'profile', values: ['2', '3'] }])).toEqual([4, 5]);
  });
  test('tag (any of)', () => {
    expect(ids([{ field: 'tag', values: ['4'] }])).toEqual([1, 5]);
    expect(ids([{ field: 'tag', values: ['4', '7'] }])).toEqual([1, 4, 5]);
  });
  test('year range, inclusive and open-ended', () => {
    expect(ids([{ field: 'year', values: ['1980', '1995'] }])).toEqual([1, 3]);
    expect(ids([{ field: 'year', values: ['', '1985'] }])).toEqual([2, 3]);
    expect(ids([{ field: 'year', values: ['2001', ''] }])).toEqual([4, 5]);
  });
  test('added in the last N days', () => {
    expect(ids([{ field: 'added', values: ['7'] }])).toEqual([1]);
    expect(ids([{ field: 'added', values: ['30'] }])).toEqual([1, 4]);
    expect(ids([{ field: 'added', values: ['90'] }])).toEqual([1, 4, 5]);
  });
  test('text query ignores case and accents, and matches non-Latin titles', () => {
    expect(ids([{ field: 'q', values: ['AMELIE'] }])).toEqual([4]);
    expect(ids([{ field: 'q', values: ['夜の'] }])).toEqual([5]);
  });
  test('clauses combine with AND', () => {
    expect(
      ids([
        { field: 'tag', values: ['4', '7'] },
        { field: 'year', values: ['2000', ''] },
      ]),
    ).toEqual([4, 5]);
  });
});

describe('sortMovies', () => {
  test('title uses the sort title; desc reverses', () => {
    expect(sortMovies(library, 'title', 'asc', ctx).map((m) => m.id)).toEqual([2, 4, 3, 1, 5]);
    expect(sortMovies(library, 'title', 'desc', ctx).map((m) => m.id)).toEqual([5, 1, 3, 4, 2]);
  });
  test('status puts what needs attention first', () => {
    expect(
      sortMovies(library, 'status', 'asc', ctx)
        .map((m) => m.id)
        .slice(0, 2),
    ).toEqual([2, 3]);
  });
  test('year and size are numeric', () => {
    expect(sortMovies(library, 'year', 'desc', ctx)[0]!.id).toBe(5);
    const sized = [movie({ id: 1, sizeOnDisk: 9 }), movie({ id: 2, sizeOnDisk: 80 })];
    expect(sortMovies(sized, 'size', 'desc', ctx)[0]!.id).toBe(2);
  });
});
