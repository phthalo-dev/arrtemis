import { createArrClient, type ArrService } from '@arrtemis/arr-client';
import { createQbitClient, type QbitClient } from '@arrtemis/qbit-client';
import { basePath } from './basePath.js';
import { handledFetch } from './http.js';

const baseUrl = () => window.location.origin + basePath();

/**
 * Typed client for one *arr service through arrtemis' proxy. Responses get the same handling as
 * `apiFetch`: arrtemis' own 401 goes to the login page; `upstream_unauthorized` refreshes the
 * service gate.
 */
export function arrClient<S extends ArrService>(service: S) {
  return createArrClient(service, { baseUrl: baseUrl(), fetch: handledFetch });
}

/** qBittorrent client through arrtemis' proxy, with the same handling as `arrClient`. */
export function qbitClient(): QbitClient {
  return createQbitClient({ baseUrl: baseUrl(), fetch: handledFetch });
}
