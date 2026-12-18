import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createArrClient } from './index.js';

function mockFetch() {
  return vi.fn<typeof fetch>(
    async () => new Response('[]', { headers: { 'content-type': 'application/json' } }),
  );
}

describe('createArrClient', () => {
  it('prefixes requests with baseUrl/api/<service>', async () => {
    const fetch = mockFetch();
    const client = createArrClient('radarr', { baseUrl: 'http://x/arrtemis', fetch });
    await client.GET('/api/v3/movie');
    const req = fetch.mock.calls[0]![0] as Request;
    expect(req.url).toBe('http://x/arrtemis/api/radarr/api/v3/movie');
    expect(req.credentials).toBe('same-origin');
  });

  it('strips a trailing slash from baseUrl', async () => {
    const fetch = mockFetch();
    const client = createArrClient('sonarr', { baseUrl: 'http://x/', fetch });
    await client.GET('/api/v3/series');
    expect((fetch.mock.calls[0]![0] as Request).url).toBe('http://x/api/sonarr/api/v3/series');
  });

  it('uses api/v1 for prowlarr', async () => {
    const fetch = mockFetch();
    const client = createArrClient('prowlarr', { baseUrl: 'http://x', fetch });
    await client.GET('/api/v1/indexer');
    expect((fetch.mock.calls[0]![0] as Request).url).toBe('http://x/api/prowlarr/api/v1/indexer');
  });

  it('rejects unknown paths at compile time', async () => {
    const client = createArrClient('radarr', { baseUrl: 'http://x', fetch: mockFetch() });
    // @ts-expect-error unknown path
    await client.GET('/api/v3/not-a-real-path');
  });
});

describe('schema fixtures', () => {
  for (const service of ['radarr', 'sonarr', 'prowlarr']) {
    const dir = new URL(`../fixtures/${service}/`, import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.schema.json'))) {
      it(`${service}/${file} is a provider schema list`, () => {
        const data: unknown = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
        expect(Array.isArray(data)).toBe(true);
        for (const el of data as Record<string, unknown>[]) {
          expect(el).toHaveProperty('implementation');
          expect(el).toHaveProperty('configContract');
          expect(Array.isArray(el.fields)).toBe(true);
        }
      });
    }
  }
});
