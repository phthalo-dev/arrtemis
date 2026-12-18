import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteTorrents,
  maindata,
  resetQbit,
  startTorrents,
  stopTorrents,
  torrentList,
} from './qbit.js';

describe('mock qbit maindata', () => {
  beforeEach(() => resetQbit());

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

  it('stop, start and delete show up in the next delta', () => {
    maindata(0);
    const running = torrentList().find((t) => t.state === 'downloading')!;
    const seeding = torrentList().find((t) => t.state === 'stalledUP')!;
    stopTorrents([running.hash, seeding.hash]);
    let delta = maindata(1);
    expect(delta.torrents?.[running.hash]).toMatchObject({ state: 'stoppedDL', dlspeed: 0 });
    expect(delta.torrents?.[seeding.hash]).toMatchObject({ state: 'stoppedUP' });

    startTorrents([running.hash, seeding.hash]);
    delta = maindata(2);
    expect(delta.torrents?.[running.hash]?.state).toBe('downloading');
    expect(delta.torrents?.[seeding.hash]?.state).toBe('stalledUP');

    deleteTorrents([seeding.hash]);
    delta = maindata(3);
    expect(delta.torrents_removed).toContain(seeding.hash);
    expect(torrentList().some((t) => t.hash === seeding.hash)).toBe(false);
  });

  it('resetQbit restores the starting library', () => {
    const before = torrentList().map((t) => t.hash);
    deleteTorrents(before.slice(0, 5));
    for (let i = 0; i < 20; i++) maindata(i + 1);
    resetQbit();
    expect(torrentList().map((t) => t.hash)).toEqual(before);
  });
});
