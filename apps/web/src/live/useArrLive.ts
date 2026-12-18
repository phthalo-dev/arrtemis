import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { connectArrHub, type ArrLiveService } from './arrHub.js';

/** Keeps `[service, ...]` queries fresh from the service's SignalR events. */
export function useArrLive(service: ArrLiveService): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const hub = connectArrHub(
      service,
      (m) => void queryClient.invalidateQueries({ queryKey: [service, m.name] }),
      () => void queryClient.invalidateQueries({ queryKey: [service] }),
    );
    return () => void hub.stop();
  }, [service, queryClient]);
}
