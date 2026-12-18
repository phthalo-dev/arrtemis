import { readdirSync, readFileSync } from 'node:fs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProviderSchema } from '@arrtemis/arr-client';

// Vitest's jsdom environment rewrites `import.meta.url`, so find the repo root from the cwd.
function fixturesRoot(): string {
  for (let dir = process.cwd(); ; dir = resolve(dir, '..')) {
    const candidate = resolve(dir, 'packages/arr-client/fixtures');
    if (existsSync(candidate)) return candidate + '/';
    if (dir === resolve(dir, '..')) throw new Error('arr-client fixtures not found');
  }
}
const root = fixturesRoot();

/** Every provider in every captured schema fixture, as `[id, provider]` (test helper, Node only). */
export function allFixtureProviders(): [string, ProviderSchema][] {
  const out: [string, ProviderSchema][] = [];
  for (const svc of ['radarr', 'sonarr', 'prowlarr']) {
    for (const f of readdirSync(root + svc).filter((n) => n.endsWith('.schema.json'))) {
      const list = JSON.parse(readFileSync(`${root}${svc}/${f}`, 'utf8')) as ProviderSchema[];
      for (const p of list)
        out.push([`${svc}/${f.replace('.schema.json', '')}/${p.implementation}`, p]);
    }
  }
  return out;
}
