import { describe, expect, it, vi } from 'vitest';
import { createQbitClient, QbitHttpError } from './client.js';

function mock(body: string, init?: ResponseInit) {
  return vi.fn<typeof fetch>(async () => new Response(body, init));
}

describe('createQbitClient', () => {
  it('hits `${baseUrl}/api/qbittorrent/api/v2/sync/maindata?rid=N`', async () => {
    const fetch = mock('{"rid":8}');
    const c = createQbitClient({ baseUrl: 'http://x/arrtemis/', fetch });
    expect(await c.maindata(7)).toEqual({ rid: 8 });
    const [url, init] = fetch.mock.calls[0]!;
    expect(String(url)).toBe('http://x/arrtemis/api/qbittorrent/api/v2/sync/maindata?rid=7');
    expect(init?.credentials).toBe('same-origin');
  });

  it('version strips leading v', async () => {
    const c = createQbitClient({ baseUrl: 'http://x', fetch: mock('v5.3.1') });
    expect(await c.version()).toBe('5.3.1');
  });

  it('torrents passes filter params', async () => {
    const fetch = mock('[]');
    const c = createQbitClient({ baseUrl: 'http://x', fetch });
    expect(await c.torrents({ filter: 'downloading', category: 'tv' })).toEqual([]);
    expect(String(fetch.mock.calls[0]![0])).toBe(
      'http://x/api/qbittorrent/api/v2/torrents/info?filter=downloading&category=tv',
    );
  });

  it('non-2xx throws QbitHttpError with status and body', async () => {
    const c = createQbitClient({
      baseUrl: 'http://x',
      fetch: mock('Forbidden', { status: 403 }),
    });
    const err = await c.version().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(QbitHttpError);
    expect((err as QbitHttpError).status).toBe(403);
    expect((err as QbitHttpError).body).toBe('Forbidden');
  });

  describe('torrent actions', () => {
    const form = (init: RequestInit | undefined) =>
      Object.fromEntries(new URLSearchParams(String(init?.body)));

    it('stop POSTs hashes joined by | to torrents/stop (5.x)', async () => {
      const fetch = mock('');
      const c = createQbitClient({ baseUrl: 'http://x', fetch });
      await c.stop(['a', 'b']);
      const [url, init] = fetch.mock.calls[0]!;
      expect(String(url)).toBe('http://x/api/qbittorrent/api/v2/torrents/stop');
      expect(init?.method).toBe('POST');
      expect(new Headers(init?.headers).get('content-type')).toBe(
        'application/x-www-form-urlencoded',
      );
      expect(form(init)).toEqual({ hashes: 'a|b' });
    });

    it('start POSTs to torrents/start', async () => {
      const fetch = mock('');
      const c = createQbitClient({ baseUrl: 'http://x', fetch });
      await c.start(['a']);
      expect(String(fetch.mock.calls[0]![0])).toBe(
        'http://x/api/qbittorrent/api/v2/torrents/start',
      );
      expect(form(fetch.mock.calls[0]![1])).toEqual({ hashes: 'a' });
    });

    it('falls back to 4.x pause/resume when stop/start 404', async () => {
      const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
        /\/(stop|start)$/.test(String(url))
          ? new Response('Not Found', { status: 404 })
          : new Response(''),
      );
      const c = createQbitClient({ baseUrl: 'http://x', fetch });
      await c.stop(['a']);
      await c.start(['a']);
      expect(fetch.mock.calls.map(([u]) => String(u).split('/').pop())).toEqual([
        'stop',
        'pause',
        'start',
        'resume',
      ]);
      expect(form(fetch.mock.calls[1]![1])).toEqual({ hashes: 'a' });
    });

    it('delete POSTs hashes and deleteFiles', async () => {
      const fetch = mock('');
      const c = createQbitClient({ baseUrl: 'http://x', fetch });
      await c.delete(['a', 'b'], true);
      await c.delete(['c'], false);
      expect(String(fetch.mock.calls[0]![0])).toBe(
        'http://x/api/qbittorrent/api/v2/torrents/delete',
      );
      expect(form(fetch.mock.calls[0]![1])).toEqual({ hashes: 'a|b', deleteFiles: 'true' });
      expect(form(fetch.mock.calls[1]![1])).toEqual({ hashes: 'c', deleteFiles: 'false' });
    });

    it('a failed action throws QbitHttpError', async () => {
      const c = createQbitClient({
        baseUrl: 'http://x',
        fetch: mock('Forbidden', { status: 403 }),
      });
      const err = await c.delete(['a'], false).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(QbitHttpError);
    });
  });
});
