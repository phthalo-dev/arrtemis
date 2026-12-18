import type { StatusKey } from '../radarr/status.js';

export type TorrentGroup =
  'downloading' | 'seeding' | 'paused' | 'checking' | 'error' | 'queued' | 'other';

/**
 * qBittorrent's raw torrent states, 4.x and 5.x, by group. 5.0 renamed `pausedDL`/`pausedUP`
 * to `stoppedDL`/`stoppedUP`; both spellings map to `paused`.
 */
const GROUP: Record<string, TorrentGroup> = {
  downloading: 'downloading',
  forcedDL: 'downloading',
  metaDL: 'downloading',
  forcedMetaDL: 'downloading',
  stalledDL: 'downloading',
  allocating: 'downloading',
  uploading: 'seeding',
  forcedUP: 'seeding',
  stalledUP: 'seeding',
  stoppedDL: 'paused',
  stoppedUP: 'paused',
  pausedDL: 'paused',
  pausedUP: 'paused',
  checkingDL: 'checking',
  checkingUP: 'checking',
  checkingResumeData: 'checking',
  moving: 'checking',
  error: 'error',
  missingFiles: 'error',
  queuedDL: 'queued',
  queuedUP: 'queued',
};

export function torrentGroup(state: string): TorrentGroup {
  return Object.hasOwn(GROUP, state) ? GROUP[state]! : 'other';
}

/** Stopped by the user (4.x "paused"): Pause/Resume starts these and stops everything else. */
export const isStopped = (state: string): boolean => torrentGroup(state) === 'paused';

/** The filter tabs, in order. Queued and other torrents show under All only. */
export const STATE_TABS = ['all', 'downloading', 'seeding', 'paused', 'checking', 'error'] as const;
export type StateTab = (typeof STATE_TABS)[number];

export const GROUP_LABEL: Record<TorrentGroup | 'all', string> = {
  all: 'All',
  downloading: 'Downloading',
  seeding: 'Seeding',
  paused: 'Paused',
  checking: 'Checking',
  error: 'Error',
  queued: 'Queued',
  other: 'Unknown',
};

/** A finer label than the group where it says something the group doesn't. */
const STATE_LABEL: Record<string, string> = {
  stalledDL: 'Stalled',
  metaDL: 'Metadata',
  forcedMetaDL: 'Metadata',
  forcedDL: 'Forced',
  forcedUP: 'Forced',
  allocating: 'Allocating',
  missingFiles: 'Missing files',
  moving: 'Moving',
};

export const stateLabel = (state: string): string =>
  STATE_LABEL[state] ?? GROUP_LABEL[torrentGroup(state)];

/**
 * The status colour for a group, from the shared status palette: blue for moving data, green
 * for seeding, amber for checking, red for errors, grey for stopped or waiting.
 */
export const GROUP_TONE: Record<TorrentGroup, StatusKey> = {
  downloading: 'queued',
  seeding: 'ok',
  paused: 'unmonitored',
  checking: 'missing',
  error: 'error',
  queued: 'unmonitored',
  other: 'unmonitored',
};
