import type { RadarrComponents } from '@arrtemis/arr-client';
import { describe, expect, test } from 'vitest';
import { movieStatus } from './status.js';

type Movie = RadarrComponents['schemas']['MovieResource'];
const mk = (p: Partial<Movie>): Movie => ({ id: 1, monitored: true, hasFile: false, ...p });

describe('movieStatus precedence: error > queued > ok > unmonitored > missing', () => {
  const queued = new Set([1]);
  test('error beats everything', () => {
    expect(
      movieStatus(mk({ hasFile: true, movieFile: { qualityCutoffNotMet: false } }), queued, true),
    ).toBe('error');
  });
  test('queued beats having a file', () => {
    expect(movieStatus(mk({ hasFile: true }), queued)).toBe('queued');
  });
  test('file means ok, even unmonitored', () => {
    expect(movieStatus(mk({ hasFile: true, monitored: false }), new Set())).toBe('ok');
  });
  test('no file and unmonitored', () => {
    expect(movieStatus(mk({ monitored: false }), new Set())).toBe('unmonitored');
  });
  test('no file, monitored: missing', () => {
    expect(movieStatus(mk({}), new Set())).toBe('missing');
  });
});
