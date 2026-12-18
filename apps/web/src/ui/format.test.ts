import { describe, expect, test } from 'vitest';
import {
  formatBytes,
  formatEta,
  formatRelativeDate,
  formatRuntime,
  formatSpeed,
} from './format.js';

describe('formatBytes (base 1000; B and kB without decimals, one decimal above)', () => {
  test.each([
    [0, '0 B'],
    [999, '999 B'],
    [1500, '2 kB'],
    [1_500_000, '1.5 MB'],
    [8_400_000_000, '8.4 GB'],
    [2_000_000_000_000, '2.0 TB'],
    [999_999, '1.0 MB'],
    [999_950_000, '1.0 GB'],
    [-1, '—'],
    [NaN, '—'],
    [Infinity, '—'],
  ])('%s -> %s', (n, out) => expect(formatBytes(n)).toBe(out));
});

describe('formatSpeed', () => {
  test.each([
    [0, '—'],
    [4_200_000, '4.2 MB/s'],
    [800, '800 B/s'],
    [-5, '—'],
    [NaN, '—'],
  ])('%s -> %s', (n, out) => expect(formatSpeed(n)).toBe(out));
});

describe('formatEta', () => {
  test.each([
    [0, '0s'],
    [45, '45s'],
    [1200, '20m'],
    [11_100, '3h 5m'],
    [7200, '2h'],
    [90_000, '1d 1h'],
    [8_640_000, '∞'],
    [-1, '—'],
    [NaN, '—'],
  ])('%s -> %s', (n, out) => expect(formatEta(n)).toBe(out));
});

describe('formatRuntime', () => {
  test.each([
    [134, '2h 14m'],
    [120, '2h'],
    [45, '45m'],
    [0, '—'],
    [-3, '—'],
    [NaN, '—'],
  ])('%s -> %s', (n, out) => expect(formatRuntime(n)).toBe(out));
});

describe('formatRelativeDate', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  test.each([
    ['2026-06-18T12:00:00Z', 'in 3 days'],
    ['2026-06-01T12:00:00Z', '2 weeks ago'],
    ['2026-06-15T12:00:00Z', 'now'],
    ['2026-06-14T12:00:00Z', 'yesterday'],
    ['2024-06-15T12:00:00Z', '2 years ago'],
    ['2026-06-15T12:59:36Z', 'in 1 hour'],
    ['nope', '—'],
  ])('%s -> %s', (iso, out) => expect(formatRelativeDate(iso, now)).toBe(out));
});
