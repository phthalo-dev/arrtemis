// Captures API schema fixtures from the dev stack (docker-compose.dev.yml).
// Usage: pnpm capture:fixtures
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixturesDir = join(root, 'packages/arr-client/fixtures');

function loadEnv(): Record<string, string> {
  const file = ['.env.dev', '.env.dev.example'].map((f) => join(root, f)).find(existsSync);
  const env: Record<string, string> = {};
  if (!file) return env;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trimStart().startsWith('#')) env[m[1]!] = m[2]!;
  }
  return env;
}

const env = loadEnv();

interface App {
  name: string;
  prefix: string;
  version: string;
  resources: string[];
}
const common = ['indexer', 'downloadclient', 'notification'];
const apps: App[] = [
  {
    name: 'radarr',
    prefix: 'RADARR',
    version: 'v3',
    resources: [...common, 'importlist', 'metadata'],
  },
  {
    name: 'sonarr',
    prefix: 'SONARR',
    version: 'v3',
    resources: [...common, 'importlist', 'metadata'],
  },
  {
    name: 'prowlarr',
    prefix: 'PROWLARR',
    version: 'v1',
    resources: [...common, 'applications', 'indexerproxy'],
  },
];

const SAMPLE_SIZE = 30;

interface IndexerSchemaEntry {
  implementation?: string;
  name?: string;
  fields?: { type?: string }[];
}

const fieldTypes = (e: IndexerSchemaEntry): string[] => [
  ...new Set((e.fields ?? []).map((f) => f.type ?? '')),
];

/** Deterministic sample: sort, take every Nth, then ensure every field type is covered. */
export function sampleIndexers(
  all: IndexerSchemaEntry[],
  size = SAMPLE_SIZE,
): IndexerSchemaEntry[] {
  const key = (e: IndexerSchemaEntry) => `${e.implementation ?? ''}\u0000${e.name ?? ''}`;
  const sorted = [...all].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  if (sorted.length <= size) return sorted;
  const step = sorted.length / size;
  const picked = new Set<number>();
  for (let i = 0; i < size; i++) picked.add(Math.floor(i * step));

  const allTypes = new Set(sorted.flatMap(fieldTypes));
  const covered = () => new Set([...picked].flatMap((i) => fieldTypes(sorted[i]!)));
  for (const type of [...allTypes].sort()) {
    if (covered().has(type)) continue;
    const idx = sorted.findIndex((e) => fieldTypes(e).includes(type));
    // Swap out the picked entry whose removal loses no covered type, latest first.
    const victims = [...picked].sort((a, b) => b - a);
    const victim = victims.find((v) => {
      const rest = new Set(
        [...picked].filter((i) => i !== v).flatMap((i) => fieldTypes(sorted[i]!)),
      );
      return fieldTypes(sorted[v]!).every((t) => rest.has(t));
    });
    if (victim !== undefined) picked.delete(victim);
    picked.add(idx);
  }
  return [...picked].sort((a, b) => a - b).map((i) => sorted[i]!);
}

async function write(path: string, data: unknown): Promise<void> {
  const full = join(fixturesDir, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${path}`);
}

async function getJson(url: string, apiKey: string): Promise<unknown> {
  const res = await fetch(url, { headers: { 'X-Api-Key': apiKey } });
  if (!res.ok) throw new Error(`${url} -> ${res.status} ${res.statusText}`);
  return res.json();
}

for (const app of apps) {
  const base = env[`${app.prefix}_URL`];
  const key = env[`${app.prefix}_API_KEY`];
  if (!base || !key) throw new Error(`Missing ${app.prefix}_URL / ${app.prefix}_API_KEY`);
  const api = `${base.replace(/\/$/, '')}/api/${app.version}`;
  await write(`${app.name}/system-status.json`, await getJson(`${api}/system/status`, key));
  for (const resource of app.resources) {
    let data = await getJson(`${api}/${resource}/schema`, key);
    if (app.name === 'prowlarr' && resource === 'indexer') {
      data = sampleIndexers(data as IndexerSchemaEntry[]);
    }
    await write(`${app.name}/${resource}.schema.json`, data);
  }
}

// qBittorrent: version text (login, then read /app/version).
{
  const base = env.QBITTORRENT_URL?.replace(/\/$/, '');
  if (base) {
    const login = await fetch(`${base}/api/v2/auth/login`, {
      method: 'POST',
      headers: { Referer: base, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        username: env.QBITTORRENT_USERNAME ?? '',
        password: env.QBITTORRENT_PASSWORD ?? '',
      }),
    });
    const cookie = login.headers.getSetCookie()[0]?.split(';')[0];
    if (!login.ok || !cookie) throw new Error(`qBittorrent login failed: ${login.status}`);
    const res = await fetch(`${base}/api/v2/app/version`, {
      headers: { Referer: base, Cookie: cookie },
    });
    const out = join(fixturesDir, 'qbittorrent/app-version.txt');
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, `${(await res.text()).trim()}\n`);
    console.log('wrote qbittorrent/app-version.txt');
  }
}
