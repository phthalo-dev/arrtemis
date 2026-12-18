import type { ProviderSchema } from '@arrtemis/arr-client';
import type { ServiceName } from '@arrtemis/server/types';
import { SECRET_MASK, isSecretField, type Provider } from '../settings/provider/model.js';

// Captured from the real apps; Vite inlines these, so no node:fs in the browser.
const schemaFiles = import.meta.glob<ProviderSchema[]>(
  '../../../../packages/arr-client/fixtures/*/*.schema.json',
  { eager: true, import: 'default' },
);

const schemas = new Map<string, ProviderSchema[]>();
for (const [path, list] of Object.entries(schemaFiles)) {
  const m = /fixtures\/([^/]+)\/([^/]+)\.schema\.json$/.exec(path);
  if (m) schemas.set(`${m[1]}/${m[2]}`, list);
}

export const schemaFor = (service: string, kind: string): ProviderSchema[] | undefined =>
  schemas.get(`${service}/${kind}`);

const store = new Map<string, Provider[]>();

function seed(service: string, kind: string): Provider[] {
  const templates = schemaFor(service, kind) ?? [];
  return templates.slice(0, 2).map((t, i) => ({
    ...structuredClone(t),
    id: i + 1,
    name: `${t.implementationName} (mock)`,
    enable: i === 0,
    fields: (t.fields ?? []).map((f) => (isSecretField(f) ? { ...f, value: SECRET_MASK } : f)),
  }));
}

export function listProviders(service: ServiceName | string, kind: string): Provider[] {
  const key = `${service}/${kind}`;
  if (!store.has(key)) store.set(key, seed(service, kind));
  return store.get(key)!;
}

export function saveProvider(service: string, kind: string, value: Provider): Provider {
  const list = listProviders(service, kind);
  const i = list.findIndex((p) => p.id === value.id);
  if (i >= 0) list[i] = value;
  else list.push(value);
  return value;
}

export const resetProviders = (): void => store.clear();
