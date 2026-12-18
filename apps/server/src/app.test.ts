import { expect, test, vi } from 'vitest';
import { createApp } from './app.js';
import type { Config } from './config.js';

const cfg = (basePath = ''): Config => ({
  port: 3000,
  basePath,
  trustProxy: false,
  auth: { mode: 'none' },
  services: {},
});

test.each(['', '/arrtemis'])(
  'base %j: unknown /api and /signalr paths are JSON 404',
  async (base) => {
    const app = createApp(cfg(base));
    for (const path of ['/api/nope', '/api', '/signalr/nope', '/api/radarr/api/v3/movie/x/y']) {
      const res = await app.request(base + path);
      expect(res.status, path).toBe(404);
      expect(await res.json()).toEqual(
        path.startsWith('/api/radarr')
          ? { error: 'service_not_configured' }
          : { error: 'not_found' },
      );
    }
  },
);

test('an unexpected error under /api is a JSON 500 without a stack trace', async () => {
  const app = createApp(cfg());
  app.get('/api/boom', () => {
    throw new Error('secret internals at /srv/app.js:12');
  });
  app.get('/elsewhere/boom', () => {
    throw new Error('secret internals at /srv/app.js:12');
  });
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await app.request('/api/boom');
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'internal' });
  const other = await app.request('/elsewhere/boom');
  expect(other.status).toBe(500);
  expect(await other.text()).not.toContain('secret internals');
  spy.mockRestore();
});
