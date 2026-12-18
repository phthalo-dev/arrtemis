import { describe, expect, test } from 'vitest';
import { contrast, palette } from './index.js';

describe('contrast()', () => {
  test('matches the WCAG reference values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    // Order does not matter.
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(contrast('#ffffff', '#777777'), 10);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});

// WCAG AA
test.each(['dark', 'light'] as const)(
  '%s: text and textMuted on bg/surface ≥ 4.5:1; status colors on surface ≥ 3:1',
  (m) => {
    const p = palette[m];
    for (const bg of [p.bg, p.surface]) {
      expect(contrast(p.text, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.textMuted, bg)).toBeGreaterThanOrEqual(4.5);
    }
    for (const c of Object.values(p.status))
      expect(contrast(c, p.surface)).toBeGreaterThanOrEqual(3);
  },
);
