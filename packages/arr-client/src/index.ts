import createClient, { type Client } from 'openapi-fetch';
import type { paths as ProwlarrPaths } from './generated/prowlarr.js';
import type { components as RadarrComponents, paths as RadarrPaths } from './generated/radarr.js';
import type { paths as SonarrPaths } from './generated/sonarr.js';

export type { paths as RadarrPaths, components as RadarrComponents } from './generated/radarr.js';
export type { paths as SonarrPaths, components as SonarrComponents } from './generated/sonarr.js';
export type {
  paths as ProwlarrPaths,
  components as ProwlarrComponents,
} from './generated/prowlarr.js';

export type ArrService = 'radarr' | 'sonarr' | 'prowlarr';

interface PathsByService {
  radarr: RadarrPaths;
  sonarr: SonarrPaths;
  prowlarr: ProwlarrPaths;
}
export type PathsFor<S extends ArrService> = PathsByService[S];

/** Shared provider shape (indexer / download client / notification / ...) used by the generic settings UI. */
export type ProviderSchema = RadarrComponents['schemas']['IndexerResource'];
export type ProviderField = RadarrComponents['schemas']['Field'];

export interface ArrClientOptions {
  /** arrtemis origin plus optional base path, e.g. `http://host/arrtemis`. */
  baseUrl: string;
  fetch?: typeof fetch;
}

export function createArrClient<S extends ArrService>(
  service: S,
  opts: ArrClientOptions,
): Client<PathsFor<S>> {
  return createClient<PathsFor<S>>({
    baseUrl: `${opts.baseUrl.replace(/\/+$/, '')}/api/${service}`,
    credentials: 'same-origin',
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });
}
