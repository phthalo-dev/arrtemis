import { describe, expect, it } from 'vitest';
import { stableOrder } from './torrentView.js';

describe('stableOrder', () => {
  it('unfrozen, is the sorted order', () => {
    expect(stableOrder(['a', 'b', 'c'], ['c', 'a', 'b'], false)).toEqual(['c', 'a', 'b']);
  });

  it('frozen, keeps shown rows in place even when the sort would move them', () => {
    expect(stableOrder(['a', 'b', 'c'], ['c', 'b', 'a'], true)).toEqual(['a', 'b', 'c']);
  });

  it('frozen, appends new rows at the end in sorted order and drops removed ones', () => {
    expect(stableOrder(['a', 'b', 'c'], ['e', 'c', 'd', 'a'], true)).toEqual(['a', 'c', 'e', 'd']);
  });

  it('frozen with nothing shown before, is the sorted order', () => {
    expect(stableOrder([], ['b', 'a'], true)).toEqual(['b', 'a']);
  });
});
