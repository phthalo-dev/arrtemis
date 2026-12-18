import { queryOptions, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { apiFetch } from './http.js';

export interface Session {
  authenticated: boolean;
  mode: 'none' | 'password';
  username?: string;
}

/** True when the user may see the app: signed in, or auth is turned off (`AUTH=none`). */
export const hasAccess = (s: Session) => s.authenticated || s.mode === 'none';

export const sessionQuery = queryOptions({
  queryKey: ['session'] as const,
  queryFn: async (): Promise<Session> => {
    const res = await apiFetch('/api/session');
    if (!res.ok) throw new Error(`GET /api/session failed: ${res.status}`);
    return (await res.json()) as Session;
  },
  staleTime: 60_000,
});

export function useSession(): UseQueryResult<Session> {
  return useQuery(sessionQuery);
}

export type LoginResult = 'ok' | 'invalid_credentials' | 'too_many_attempts' | 'error';

export async function login(username: string, password: string): Promise<LoginResult> {
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (res.ok) return 'ok';
  if (res.status === 401) return 'invalid_credentials';
  if (res.status === 429) return 'too_many_attempts';
  return 'error';
}

/** Rejects when the server did not end the session (non-ok response or network error). */
export async function logout(): Promise<void> {
  const res = await apiFetch('/api/auth/logout', { method: 'POST' });
  if (!res.ok) throw new Error(`POST /api/auth/logout failed: ${res.status}`);
}
