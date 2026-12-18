import { createQbitClient, mergeMaindata, type Maindata } from '@arrtemis/qbit-client';
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { basePath } from '../api/basePath.js';
import { useServices } from '../api/services.js';

export const QBIT_POLL_MS = 1500;
const KEY = ['qbittorrent', 'maindata'] as const;

const isVisible = () => document.visibilityState === 'visible';

/**
 * qBittorrent's `sync/maindata`, polled every 1.5 s while qBittorrent is `ok` and the tab is
 * visible. Each poll sends the previous `rid` and merges the delta into the cached snapshot;
 * returning to a hidden tab does a full refresh (rid 0).
 */
export function useQbitMaindata(): UseQueryResult<Maindata> {
  const queryClient = useQueryClient();
  const { data: services } = useServices();
  const ok = services?.find((s) => s.name === 'qbittorrent')?.state === 'ok';
  const [visible, setVisible] = useState(isVisible);
  const fullRefresh = useRef(false);

  const query = useQuery<Maindata>({
    queryKey: KEY,
    enabled: ok && visible,
    refetchInterval: QBIT_POLL_MS,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const prev = queryClient.getQueryData<Maindata>(KEY);
      const rid = fullRefresh.current ? 0 : (prev?.rid ?? 0);
      const client = createQbitClient({ baseUrl: window.location.origin + basePath() });
      const delta = await client.maindata(rid);
      // Cleared only on success, so a failed rid-0 request is retried as rid 0. An in-flight
      // old-rid delta racing a visibility reset is benign: React Query dedupes the fetches and
      // the next tick does the full_update.
      if (rid === 0) fullRefresh.current = false;
      return mergeMaindata(prev, delta);
    },
  });

  useEffect(() => {
    const onChange = () => {
      const v = isVisible();
      if (v) fullRefresh.current = true;
      setVisible(v);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return query;
}
