import type { MaindataDelta, Torrent } from '@arrtemis/qbit-client';
import full from '../../../../packages/qbit-client/src/__fixtures__/maindata-full.json';

const now = Math.floor(Date.now() / 1000);
const mk = (hash: string, name: string, over: Partial<Torrent>): Torrent => ({
  hash,
  name,
  state: 'downloading',
  progress: 0.3,
  dlspeed: 4_200_000,
  upspeed: 120_000,
  size: 8_400_000_000,
  eta: 1200,
  category: 'movies',
  tags: '',
  added_on: now - 3600,
  ...over,
});

const torrents: Record<string, Torrent> = Object.fromEntries(
  [
    mk('a1', 'Big.Buck.Bunny.2008.2160p.BluRay.x265', { progress: 0.42 }),
    mk('b2', 'Sintel.2010.1080p.WEB-DL.DDP5.1', {
      progress: 0.88,
      size: 3_100_000_000,
      dlspeed: 9_000_000,
    }),
    mk('c3', 'Tears.of.Steel.S01E01.1080p', {
      category: 'tv',
      progress: 1,
      state: 'stalledUP',
      dlspeed: 0,
      upspeed: 40_000,
      eta: 8640000,
    }),
  ].map((t) => [t.hash, t]),
);

/** `rid 0` is a full snapshot; any other rid gets a small delta (progress ticking). */
export function maindata(rid: number): MaindataDelta {
  if (rid === 0) {
    return { ...(full as unknown as MaindataDelta), full_update: true, rid: 1, torrents };
  }
  const delta: Record<string, Partial<Torrent>> = {};
  for (const t of Object.values(torrents)) {
    if (t.state !== 'downloading') continue;
    t.progress = Math.min(1, t.progress + 0.004);
    if (t.progress >= 1) Object.assign(t, { state: 'stalledUP', dlspeed: 0, eta: 8640000 });
    delta[t.hash] = { progress: t.progress, state: t.state, dlspeed: t.dlspeed };
  }
  return { rid: rid + 1, torrents: delta } as unknown as MaindataDelta;
}
