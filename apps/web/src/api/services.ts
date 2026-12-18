import type { ServiceStatus } from '@arrtemis/server/types';
import { queryOptions, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from './http.js';

/**
 * `GET /api/services`: the configured services and whether each is usable. Polled every 30 s and
 * refetched on window focus, so a service that comes back recovers without a reload.
 */
export const servicesQuery = queryOptions({
  queryKey: ['services'] as const,
  queryFn: async (): Promise<ServiceStatus[]> => {
    const res = await apiFetch('/api/services');
    if (!res.ok) throw new Error(`GET /api/services failed: ${res.status}`);
    return (await res.json()) as ServiceStatus[];
  },
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
});

export function useServices(): UseQueryResult<ServiceStatus[]> {
  return useQuery(servicesQuery);
}
