import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback } from 'react';
import { logout } from '../api/session.js';

const SIGN_OUT_KEY = ['signOut'] as const;

/**
 * Ends the session, then drops every cached query (the next user must not see this one's data)
 * and goes to the login screen. A failed sign-out stays put; `useSignOutFailed` reports it. The
 * returned function never rejects.
 */
export function useSignOut(): () => void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { mutate } = useMutation({
    mutationKey: SIGN_OUT_KEY,
    mutationFn: logout,
    onSuccess: async () => {
      queryClient.clear();
      await router.navigate({ to: '/login' });
    },
  });
  return useCallback(() => mutate(), [mutate]);
}

/** True while the most recent sign-out attempt (from any caller) failed. */
export function useSignOutFailed(): boolean {
  const statuses = useMutationState({
    filters: { mutationKey: SIGN_OUT_KEY },
    select: (m) => m.state.status,
  });
  return statuses.at(-1) === 'error';
}
