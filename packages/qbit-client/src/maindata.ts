import type { Maindata, MaindataDelta, QbitCategory, Torrent } from './types.js';

const EMPTY: Maindata = { rid: 0, torrents: {}, categories: {}, tags: [], server_state: {} };

/**
 * Applies a `sync/maindata` delta to the previous snapshot. Pure: returns new
 * objects and never mutates `prev` or `delta`. `prev === undefined` or
 * `delta.full_update` starts from empty.
 */
export function mergeMaindata(prev: Maindata | undefined, delta: MaindataDelta): Maindata {
  const base = prev === undefined || delta.full_update === true ? EMPTY : prev;

  const torrents: Record<string, Torrent> = { ...base.torrents };
  for (const [hash, partial] of Object.entries(delta.torrents ?? {})) {
    // A hash unseen in prev is inserted from its partial; the cast may leave
    // required fields missing if qBittorrent sent an incomplete first entry.
    torrents[hash] = { ...torrents[hash], ...partial } as Torrent;
  }
  for (const hash of delta.torrents_removed ?? []) delete torrents[hash];

  const categories: Record<string, QbitCategory> = { ...base.categories };
  for (const [name, partial] of Object.entries(delta.categories ?? {})) {
    categories[name] = { ...categories[name], ...partial } as QbitCategory;
  }
  for (const name of delta.categories_removed ?? []) delete categories[name];

  const removedTags = new Set(delta.tags_removed ?? []);
  const tags = [...new Set([...base.tags, ...(delta.tags ?? [])])].filter(
    (t) => !removedTags.has(t),
  );

  return {
    rid: delta.rid,
    torrents,
    categories,
    tags,
    server_state: { ...base.server_state, ...delta.server_state },
  };
}
