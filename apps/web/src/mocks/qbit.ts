import type { MaindataDelta, QbitCategory, Torrent, TorrentState } from '@arrtemis/qbit-client';
import full from '../../../../packages/qbit-client/src/__fixtures__/maindata-full.json';
import { rng } from './radarr/library.js';

const COUNT = 150;
const now = Math.floor(Date.now() / 1000);
const r = rng(7);
const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)]!;

const categories: Record<string, QbitCategory> = {
  movies: { name: 'movies', savePath: '/downloads/movies' },
  tv: { name: 'tv', savePath: '/downloads/tv' },
  anime: { name: 'anime', savePath: '/downloads/anime' },
  software: { name: 'software', savePath: '/downloads/software' },
};
const tagList = ['cross-seed', 'priority', 'private'] as const;
const trackers = [
  'https://tracker.example-alpha.test/announce',
  'https://tracker.example-beta.test/announce',
  'udp://open.example-gamma.test:6969/announce',
] as const;

// Roughly: lots seeding, a fair few downloading, the rest spread over the odd states.
const STATE_MIX: [TorrentState, number][] = [
  ['downloading', 18],
  ['stalledDL', 12],
  ['uploading', 30],
  ['stalledUP', 40],
  ['stoppedDL', 10],
  ['stoppedUP', 14],
  ['queuedDL', 10],
  ['checkingDL', 5],
  ['error', 6],
  ['missingFiles', 5],
];

const ADJ = [
  'Silent',
  'Crimson',
  'Hollow',
  'Electric',
  'Midnight',
  'Golden',
  'Paper',
  'Velvet',
  'Neon',
  'Iron',
];
const NOUN = [
  'Harbor',
  'Orchard',
  'Signal',
  'Lantern',
  'Station',
  'Garden',
  'Engine',
  'Archive',
  'Tide',
  'Citadel',
];
const QUAL = ['2160p.BluRay.x265', '1080p.WEB-DL.DDP5.1', '1080p.BluRay.x264', '720p.HDTV.x264'];

const hash = (i: number): string =>
  (0xabc000 + i * 2654435761).toString(16).padStart(40, '0').slice(-40);

function make(i: number, state: TorrentState): Torrent {
  const category = pick(['movies', 'movies', 'movies', 'tv', 'tv', 'anime', 'software']);
  const base = `${pick(ADJ)}.${pick(NOUN)}`;
  const name =
    category === 'tv'
      ? `${base}.S0${1 + Math.floor(r() * 4)}E0${1 + Math.floor(r() * 9)}.${pick(QUAL)}`
      : category === 'software'
        ? `${base}.Suite.v${1 + Math.floor(r() * 9)}.${Math.floor(r() * 9)}.Linux.x64`
        : `${base}.${1980 + Math.floor(r() * 46)}.${pick(QUAL)}`;
  const size = Math.round((0.4 + r() * 40) * 1_073_741_824);
  const downloadingish = [
    'downloading',
    'stalledDL',
    'stoppedDL',
    'queuedDL',
    'checkingDL',
    'error',
    'missingFiles',
  ].includes(state);
  const progress =
    state === 'downloading' ||
    state === 'stalledDL' ||
    state === 'stoppedDL' ||
    state === 'queuedDL'
      ? Math.round(r() * 95) / 100
      : downloadingish
        ? Math.round(r() * 80) / 100
        : 1;
  const dlspeed = state === 'downloading' ? Math.round(500_000 + r() * 12_000_000) : 0;
  const upspeed =
    state === 'uploading'
      ? Math.round(50_000 + r() * 3_000_000)
      : state === 'downloading'
        ? Math.round(r() * 200_000)
        : 0;
  const tagN = Math.floor(r() * 3);
  const tags = tagList.filter(() => tagN > 0 && r() < 0.5).join(',');
  return {
    hash: hash(i),
    name,
    state,
    progress,
    dlspeed,
    upspeed,
    size,
    eta: dlspeed > 0 ? Math.round((size * (1 - progress)) / dlspeed) : 8_640_000,
    category,
    tags,
    added_on: now - Math.floor(r() * 90 * 86_400),
    tracker: pick(trackers),
    ratio: Math.round(r() * 400) / 100,
    num_seeds: Math.floor(r() * 30),
    num_leechs: Math.floor(r() * 8),
    save_path: `${categories[category]!.savePath}/`,
  };
}

const torrents: Record<string, Torrent> = {};
let serial = 0;
for (const [state, n] of STATE_MIX) {
  for (let k = 0; k < n; k++) {
    const t = make(serial++, state);
    torrents[t.hash] = t;
  }
}
// Pad to COUNT with seeding torrents if the mix is short.
while (Object.keys(torrents).length < COUNT) {
  const t = make(serial++, 'stalledUP');
  torrents[t.hash] = t;
}

export const torrentList = (): Torrent[] => Object.values(torrents);

let tick = 0;

/** `rid 0` is a full snapshot; any other rid gets only the fields that changed. */
export function maindata(rid: number): MaindataDelta {
  if (rid === 0) {
    return {
      ...(full as unknown as MaindataDelta),
      full_update: true,
      rid: 1,
      torrents,
      categories,
      tags: [...tagList],
    };
  }
  tick++;
  const delta: Record<string, Partial<Torrent>> = {};
  const removed: string[] = [];
  for (const t of Object.values(torrents)) {
    if (t.state !== 'downloading') continue;
    const dlspeed = Math.max(300_000, Math.round(t.dlspeed * (0.85 + r() * 0.3)));
    t.progress = Math.min(1, t.progress + dlspeed / t.size);
    t.dlspeed = dlspeed;
    if (t.progress >= 1) {
      Object.assign(t, { progress: 1, state: 'stalledUP', dlspeed: 0, eta: 8_640_000 });
      delta[t.hash] = { progress: 1, state: t.state, dlspeed: 0, eta: t.eta };
    } else {
      t.eta = Math.round((t.size * (1 - t.progress)) / dlspeed);
      delta[t.hash] = { progress: t.progress, dlspeed, eta: t.eta };
    }
  }
  // Now and then a torrent appears or disappears.
  if (tick % 9 === 0) {
    const t = make(serial++, 'downloading');
    t.added_on = Math.floor(Date.now() / 1000);
    t.progress = 0;
    t.eta = Math.round(t.size / Math.max(1, t.dlspeed));
    torrents[t.hash] = t;
    delta[t.hash] = t;
  }
  if (tick % 13 === 0) {
    const victim = Object.values(torrents).find(
      (t) => t.state === 'stoppedUP' || t.state === 'stalledUP',
    );
    if (victim) {
      delete torrents[victim.hash];
      delete delta[victim.hash];
      removed.push(victim.hash);
    }
  }
  return {
    rid: rid + 1,
    torrents: delta,
    ...(removed.length > 0 ? { torrents_removed: removed } : {}),
  };
}
