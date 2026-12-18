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
});
