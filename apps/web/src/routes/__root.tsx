import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet, redirect } from '@tanstack/react-router';
import { hasAccess, sessionQuery } from '../api/session.js';
import { ServerError } from '../shell/ServerError.js';

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.fetchQuery(sessionQuery);
    if (!hasAccess(session) && location.pathname !== '/login') {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
    return { session };
  },
  component: Outlet,
  errorComponent: ServerError,
  notFoundComponent: () => null,
});
