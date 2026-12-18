import { describe, expect, test } from 'vitest';
import {
  canonicalSearch,
  readMovieViewPrefs,
  resolveSearch,
  validateMoviesSearch,
  VIEW_STORAGE_KEY,
} from './movieView.js';

describe('movie list search params', () => {
  test('invalid values are dropped', () => {
    expect(validateMoviesSearch({ view: 'bogus', sort: 'nope', dir: 'up', f: 7, x: 1 })).toEqual({
      view: undefined,
      sort: undefined,
      dir: undefined,
      f: undefined,
    });
  });

  test('absent values resolve to the defaults', () => {
    expect(resolveSearch({})).toEqual({ view: 'list', sort: 'title', dir: 'asc', f: undefined });
    expect(resolveSearch({ sort: 'year' }).dir).toBe('desc');
  });

  test('canonical search params leave out every default', () => {
    expect(canonicalSearch({ view: 'list', sort: 'title', dir: 'asc', f: '' })).toEqual({});
    expect(canonicalSearch({ sort: 'year', dir: 'desc' })).toEqual({ sort: 'year' });
    expect(
      canonicalSearch({ view: 'grid', sort: 'year', dir: 'asc', f: 'status:missing' }),
    ).toEqual({ view: 'grid', sort: 'year', dir: 'asc', f: 'status:missing' });
  });
});

describe('stored view prefs', () => {
  test('keep only density and columns; older stored view/sort/filters are ignored', () => {
    localStorage.setItem(
      VIEW_STORAGE_KEY,
      JSON.stringify({
        density: 'comfortable',
        columns: ['year', 'bogus'],
        view: 'grid',
        f: 'x:1',
      }),
    );
    expect(readMovieViewPrefs()).toEqual({ density: 'comfortable', columns: ['year'] });
  });

  test('garbage falls back to the defaults', () => {
    localStorage.setItem(VIEW_STORAGE_KEY, '{nope');
    expect(readMovieViewPrefs()).toEqual({
      density: 'compact',
      columns: ['status', 'year', 'profile', 'size', 'added'],
    });
  });
});
