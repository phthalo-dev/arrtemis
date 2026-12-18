import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/maindata-full.json' with { type: 'json' };
import { mergeMaindata } from './maindata.js';
import type { Maindata, MaindataDelta, Torrent } from './types.js';

function torrent(hash: string, extra: Partial<Torrent> = {}): Torrent {
  return {
    hash,
    name: `name-${hash}`,
    state: 'downloading',
    progress: 0.1,
    dlspeed: 0,
    upspeed: 0,
    size: 100,
    eta: 0,
    category: '',
    tags: '',
    added_on: 1,
    ...extra,
  };
}

function base(): Maindata {
  return {
    rid: 1,
    torrents: { A: torrent('A') },
    categories: { tv: { name: 'tv', savePath: '/tv' } },
    tags: ['x', 'y'],
    server_state: { dl_info_speed: 1, connection_status: 'connected' },
  };
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

describe('mergeMaindata', () => {
  it('full_update replaces everything', () => {
    const delta: MaindataDelta = {
      rid: 5,
      full_update: true,
      torrents: { B: torrent('B') },
    };
    const out = mergeMaindata(base(), delta);
    expect(Object.keys(out.torrents)).toEqual(['B']);
    expect(out.categories).toEqual({});
    expect(out.tags).toEqual([]);
    expect(out.server_state).toEqual({});
    expect(out.rid).toBe(5);
  });

  it('partial torrent fields merge into existing torrent', () => {
    const out = mergeMaindata(base(), { rid: 2, torrents: { A: { progress: 0.5 } } });
    expect(out.torrents.A!.progress).toBe(0.5);
    expect(out.torrents.A!.name).toBe('name-A');
  });

  it('new hash in delta inserted; torrents_removed deleted', () => {
    const out = mergeMaindata(base(), {
      rid: 2,
      torrents: { C: { name: 'c' } },
      torrents_removed: ['A'],
    });
    expect(out.torrents.A).toBeUndefined();
    expect(out.torrents.C!.name).toBe('c');
  });

  it('categories/tags added and removed', () => {
    const out = mergeMaindata(base(), {
      rid: 2,
      categories: { movies: { name: 'movies', savePath: '/m' }, tv: { savePath: '/tv2' } },
      tags: ['z', 'x'],
      tags_removed: ['y'],
    });
    expect(out.categories.movies).toEqual({ name: 'movies', savePath: '/m' });
    expect(out.categories.tv).toEqual({ name: 'tv', savePath: '/tv2' });
    expect(out.tags).toEqual(['x', 'z']);

    const out2 = mergeMaindata(out, { rid: 3, categories_removed: ['tv'] });
    expect(out2.categories.tv).toBeUndefined();
    expect(out2.categories.movies).toBeDefined();
  });

  it('server_state shallow-merged; rid updated', () => {
    const out = mergeMaindata(base(), { rid: 9, server_state: { dl_info_speed: 42 } });
    expect(out.server_state).toEqual({ dl_info_speed: 42, connection_status: 'connected' });
    expect(out.rid).toBe(9);
  });

  it('prev undefined treated as full update', () => {
    const out = mergeMaindata(undefined, {
      rid: 1,
      torrents: { A: torrent('A') },
      tags: ['t'],
    });
    expect(out.torrents.A!.name).toBe('name-A');
    expect(out.tags).toEqual(['t']);
    expect(out.categories).toEqual({});
  });

  it('does not mutate prev or delta', () => {
    const prev = deepFreeze(base());
    const delta = deepFreeze<MaindataDelta>({
      rid: 2,
      torrents: { A: { progress: 0.9 }, B: { name: 'b' } },
      torrents_removed: ['Z'],
      categories: { tv: { savePath: '/n' } },
      categories_removed: ['nope'],
      tags: ['q'],
      tags_removed: ['x'],
      server_state: { dl_info_speed: 3 },
    });
    expect(() => mergeMaindata(prev, delta)).not.toThrow();
    expect(prev.torrents.A!.progress).toBe(0.1);
    expect(prev.tags).toEqual(['x', 'y']);
  });

  it('applies a real rid=0 response from qBittorrent 5.3.1', () => {
    const out = mergeMaindata(undefined, fixture as MaindataDelta);
    expect(out.rid).toBe(fixture.rid);
    expect(out.server_state.connection_status).toBe('connected');
    expect(out.torrents).toEqual({});
  });

  it('keeps the identity of torrents a delta did not touch', () => {
    const prev: Maindata = { ...base(), torrents: { A: torrent('A'), B: torrent('B') } };
    const out = mergeMaindata(prev, { rid: 2, torrents: { A: { progress: 0.5 } } });
    expect(out.torrents.B).toBe(prev.torrents.B);
    expect(out.torrents.A).not.toBe(prev.torrents.A);
  });
});
