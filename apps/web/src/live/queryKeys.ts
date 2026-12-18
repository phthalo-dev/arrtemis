/*
 * Query-key convention, used by every feature: `[service, resourceName, ...params]`.
 *
 * - `service` is a service name: 'radarr' | 'sonarr' | 'prowlarr' | 'qbittorrent'.
 * - `resourceName` matches the SignalR message `name` the *arr apps send for that resource
 *   (e.g. 'movie', 'queue', 'health'), so live updates can invalidate by prefix.
 * - Anything after that identifies one entity or one variant: ['radarr', 'movie', 12].
 *
 * Invalidating ['radarr', 'movie'] therefore refreshes the movie list and every movie detail;
 * invalidating ['radarr'] refreshes everything for that service.
 */
export function queryKey(service: string, resource: string, ...params: unknown[]): unknown[] {
  return [service, resource, ...params];
}
