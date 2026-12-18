import type { Torrent } from '@arrtemis/qbit-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@var-ui/react';
import { useMemo, useRef } from 'react';
import { qbitClient } from '../api/clients.js';
import { isStopped } from './torrentState.js';

const MAINDATA = ['qbittorrent', 'maindata'] as const;

/**
 * Pause/resume and delete for one torrent, with toasts. On success the maindata poll runs at
 * once, so the list shows the new state without waiting for the next tick. A pause/resume of a
 * torrent whose last one is still in flight is ignored, so a quick double press can't send the
 * same request twice.
 */
export function useTorrentActions() {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.refetchQueries({ queryKey: MAINDATA });
  const toggling = useRef(new Set<string>());

  const toggle = useMutation({
    mutationFn: async (t: Torrent) => {
      const stopped = isStopped(t.state);
      await (stopped ? qbitClient().start([t.hash]) : qbitClient().stop([t.hash]));
      return stopped;
    },
    onSuccess: (resumed, t) => {
      refresh();
      toast({ title: resumed ? 'Torrent resumed' : 'Torrent paused', description: t.name });
    },
    onError: (_e, t) =>
      toast({
        title: isStopped(t.state) ? 'Couldn’t resume torrent' : 'Couldn’t pause torrent',
        description: 'qBittorrent didn’t accept it.',
        tone: 'danger',
      }),
    // Here, not on `mutate`: per-call callbacks fire only for the latest call.
    onSettled: (_r, _e, t) => void toggling.current.delete(t.hash),
  });

  const remove = useMutation({
    mutationFn: async ({ torrent, deleteFiles }: { torrent: Torrent; deleteFiles: boolean }) =>
      qbitClient().delete([torrent.hash], deleteFiles),
    onSuccess: (_r, { torrent, deleteFiles }) => {
      refresh();
      toast({
        title: deleteFiles ? 'Torrent and files deleted' : 'Torrent deleted',
        description: torrent.name,
      });
    },
    onError: () =>
      toast({
        title: 'Couldn’t delete torrent',
        description: 'qBittorrent didn’t accept it.',
        tone: 'danger',
      }),
  });

  const { mutate: toggleMutate } = toggle;
  const { mutate: removeMutate } = remove;
  return useMemo(
    () => ({
      toggle: (t: Torrent) => {
        if (toggling.current.has(t.hash)) return;
        toggling.current.add(t.hash);
        toggleMutate(t);
      },
      remove: (torrent: Torrent, deleteFiles: boolean, onDone?: () => void) =>
        removeMutate({ torrent, deleteFiles }, { onSuccess: onDone }),
    }),
    [toggleMutate, removeMutate],
  );
}
