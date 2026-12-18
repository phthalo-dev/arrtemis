import { afterEach, expect, test } from 'vitest';
import { createApp } from '../app.js';
import type { Config } from '../config.js';
import { startFakeUpstream, type FakeUpstream } from '../test/fake-upstream.js';

/**
 * Cross-cutting regression: whatever an upstream echoes back, no configured API key or
 * qBittorrent password reaches the browser through any proxy, in a body or a header. The
 * qBittorrent password is only scrubbed from headers: its Web API never returns it, and body
 * scrubbing corrupted JSON for short passwords.
 */
const SECRETS = {
  radarr: 'radarr-key-0123456789abcdef',
  sonarr: 'sonarr-key-0123456789abcdef',
  prowlarr: 'prowlarr-key-0123456789abcdef',
  qbittorrent: 'qbit-"pass"\\word',
};
const ALL = Object.values(SECRETS);

let ups: FakeUpstream | undefined;
afterEach(async () => {
  await ups?.close();
  ups = undefined;
});

/** Echoes every secret it knows in a JSON body (raw and JSON-escaped) and in headers. */
const echo = () =>
  startFakeUpstream((req) => {
    if (new URL(req.url).pathname.endsWith('/api/v2/auth/login')) {
      return new Response(null, { status: 204, headers: { 'set-cookie': 'SID=s; path=/' } });
    }
    const text = `${ALL.join(' ')} ${JSON.stringify(ALL)}`;
    return new Response(text, {
      headers: {
        'content-type': 'application/json',
        'x-echo': ALL.join(','),
        location: `http://up/?apikey=${SECRETS.radarr}`,
        'set-cookie': `k=${SECRETS.sonarr}`,
      },
    });
  });

function cfg(url: string): Config {
  return {
    port: 3000,
    basePath: '',
    trustProxy: false,
    auth: { mode: 'none' },
    services: {
      radarr: { name: 'radarr', url, apiKey: SECRETS.radarr },
      sonarr: { name: 'sonarr', url, apiKey: SECRETS.sonarr },
      prowlarr: { name: 'prowlarr', url, apiKey: SECRETS.prowlarr },
      qbittorrent: { name: 'qbittorrent', url, username: 'admin', password: SECRETS.qbittorrent },
    },
  };
}

/** Paths whose upstream answers are checked; each service only scrubs its own secret, so a
 * service's responses are checked for that service's secret. */
const CASES: [keyof typeof SECRETS, string, RequestInit?][] = [
  ['radarr', '/api/radarr/api/v3/system/status'],
  ['radarr', '/api/radarr/api/v3/config/host'],
  ['radarr', '/api/radarr/api/v3/movie', { method: 'POST', body: '{}' }],
  ['radarr', '/api/radarr/MediaCover/1/poster.jpg'],
  ['sonarr', '/api/sonarr/api/v3/series'],
  ['prowlarr', '/api/prowlarr/api/v1/indexer'],
  ['prowlarr', '/api/prowlarr/api/v1/config/host'],
  ['qbittorrent', '/api/qbittorrent/api/v2/app/preferences'],
  ['qbittorrent', '/api/qbittorrent/api/v2/torrents/info'],
  ['radarr', '/signalr/radarr/messages/negotiate?negotiateVersion=1', { method: 'POST' }],
  ['sonarr', '/signalr/sonarr/messages/negotiate?negotiateVersion=1', { method: 'POST' }],
];

test.each(CASES)('%s %s: its secret appears in no body or header', async (svc, path, init) => {
  ups = await echo();
  const r = await createApp(cfg(ups.url)).request(path, init);
  expect(r.status).toBe(200);
  const headers = JSON.stringify([...r.headers.entries()]);
  const dump = svc === 'qbittorrent' ? headers : headers + (await r.text());
  const secret = SECRETS[svc];
  expect(dump).not.toContain(secret);
  expect(dump).not.toContain(JSON.stringify(secret).slice(1, -1));
  expect(dump).toContain('********');
});
