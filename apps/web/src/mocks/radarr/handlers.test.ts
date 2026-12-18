import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { radarrHandlers, resetRadarr } from './handlers.js';

const server = setupServer(...radarrHandlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => resetRadarr());
afterAll(() => server.close());

const get = (p: string) => fetch(new URL(p, location.origin));

describe('radarr mock handlers', () => {
  it('lists 300 movies and serves one', async () => {
    const list = (await (await get('/api/radarr/api/v3/movie')).json()) as { id: number }[];
    expect(list).toHaveLength(300);
    const one = await get('/api/radarr/api/v3/movie/5');
    expect((await one.json()).id).toBe(5);
    expect((await get('/api/radarr/api/v3/movie/99999')).status).toBe(404);
  });

  it('PUT movie persists and echoes', async () => {
    const m = await (await get('/api/radarr/api/v3/movie/10')).json();
    const res = await fetch('/api/radarr/api/v3/movie/10', {
      method: 'PUT',
      body: JSON.stringify({ ...m, monitored: !m.monitored }),
    });
    expect((await res.json()).monitored).toBe(!m.monitored);
    expect((await (await get('/api/radarr/api/v3/movie/10')).json()).monitored).toBe(!m.monitored);
  });

  it('round-trips media management config, keeping unshown fields', async () => {
    const cfg = await (await get('/api/radarr/api/v3/config/mediamanagement')).json();
    expect(cfg.id).toBe(1);
    const res = await fetch('/api/radarr/api/v3/config/mediamanagement', {
      method: 'PUT',
      body: JSON.stringify({ ...cfg, recycleBin: '/trash' }),
    });
    const next = await res.json();
    expect(next.recycleBin).toBe('/trash');
    expect(next.chmodFolder).toBe(cfg.chmodFolder);
  });

  it('serves SVG art and 404s the broken poster', async () => {
    const ok = await get('/api/radarr/MediaCover/3/poster.jpg?lastWrite=1');
    expect(ok.headers.get('content-type')).toBe('image/svg+xml');
    expect(await ok.text()).toContain('<svg');
    expect((await get('/api/radarr/MediaCover/6/poster-missing.jpg')).status).toBe(404);
  });

  it('serves profiles, tags, root folders, files and history', async () => {
    expect(await (await get('/api/radarr/api/v3/qualityprofile')).json()).toHaveLength(3);
    expect(await (await get('/api/radarr/api/v3/tag')).json()).toHaveLength(6);
    expect(await (await get('/api/radarr/api/v3/rootfolder')).json()).toHaveLength(2);
    expect(await (await get('/api/radarr/api/v3/moviefile?movieId=1')).json()).toHaveLength(1);
    expect(
      (await (await get('/api/radarr/api/v3/history/movie?movieId=1')).json()).length,
    ).toBeGreaterThan(0);
  });

  it('POST command returns a queued command', async () => {
    const res = await fetch('/api/radarr/api/v3/command', {
      method: 'POST',
      body: JSON.stringify({ name: 'RefreshMovie', movieIds: [1] }),
    });
    expect((await res.json()).status).toBe('queued');
  });
});
