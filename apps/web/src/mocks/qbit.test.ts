import { describe, expect, it } from 'vitest';
import { maindata } from './qbit.js';

describe('mock qbit maindata', () => {
  it('sends ~150 torrents in the full snapshot, then only changes', () => {
    const full = maindata(0);
    expect(full.full_update).toBe(true);
    expect(Object.keys(full.torrents ?? {}).length).toBeGreaterThanOrEqual(150);
    expect(Object.keys(full.categories ?? {})).toHaveLength(4);
    const states = new Set(Object.values(full.torrents ?? {}).map((t) => t.state));
    for (const s of [
      'downloading',
      'stalledDL',
      'uploading',
      'stalledUP',
      'stoppedDL',
      'stoppedUP',
      'queuedDL',
      'checkingDL',
      'error',
      'missingFiles',
    ]) {
      expect(states.has(s as never)).toBe(true);
    }
    const delta = maindata(1);
    expect(delta.full_update).toBeUndefined();
    expect(Object.keys(delta.torrents ?? {}).length).toBeLessThan(60);
  });

  it('eventually adds and removes torrents', () => {
    let removed = 0;
    for (let i = 0; i < 30; i++) removed += maindata(i + 1).torrents_removed?.length ?? 0;
    expect(removed).toBeGreaterThan(0);
  });
});
