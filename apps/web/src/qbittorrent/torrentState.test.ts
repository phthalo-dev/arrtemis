import { describe, expect, it } from 'vitest';
import { isStopped, torrentGroup, type TorrentGroup } from './torrentState.js';

describe('torrentGroup', () => {
  const cases: [string, TorrentGroup][] = [
    // qBittorrent 5.x and 4.x share most names.
    ['downloading', 'downloading'],
    ['forcedDL', 'downloading'],
    ['metaDL', 'downloading'],
    ['forcedMetaDL', 'downloading'],
    ['stalledDL', 'downloading'],
    ['allocating', 'downloading'],
    ['uploading', 'seeding'],
    ['forcedUP', 'seeding'],
    ['stalledUP', 'seeding'],
    // 5.x renamed paused* to stopped*.
    ['stoppedDL', 'paused'],
    ['stoppedUP', 'paused'],
    ['pausedDL', 'paused'],
    ['pausedUP', 'paused'],
    ['checkingDL', 'checking'],
    ['checkingUP', 'checking'],
    ['checkingResumeData', 'checking'],
    ['moving', 'checking'],
    ['error', 'error'],
    ['missingFiles', 'error'],
    ['queuedDL', 'queued'],
    ['queuedUP', 'queued'],
    ['unknown', 'other'],
  ];

  it.each(cases)('%s → %s', (state, group) => {
    expect(torrentGroup(state)).toBe(group);
  });

  it('maps anything it does not know to other', () => {
    expect(torrentGroup('somethingNew')).toBe('other');
    expect(torrentGroup('')).toBe('other');
  });

  it('isStopped is true for 4.x paused and 5.x stopped states only', () => {
    expect(['stoppedDL', 'stoppedUP', 'pausedDL', 'pausedUP'].every(isStopped)).toBe(true);
    expect(['downloading', 'stalledUP', 'error', 'queuedDL'].some(isStopped)).toBe(false);
  });
});
