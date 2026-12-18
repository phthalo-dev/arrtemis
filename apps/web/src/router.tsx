import { QueryClient } from '@tanstack/react-query';
import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useEffect } from 'react';
import { basePath } from './api/basePath.js';
import { setNavigator } from './api/http.js';
import { sessionQuery } from './api/session.js';
import { appLocation } from './appLocation.js';
import { routeTree } from './routeTree.gen.js';

export function createAppRouter(opts: { history?: RouterHistory; queryClient?: QueryClient } = {}) {
  const queryClient =
    opts.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
  return createRouter({
    routeTree,
    history: opts.history,
    basepath: basePath() || '/',
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}

export function App({ router }: { router: AppRouter }) {
  useEffect(() => {
    // A 401 from the API means the session is gone: drop the cached one so the gate re-checks.
    setNavigator((path) => {
      router.options.context.queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
      void router.navigate(appLocation(path) as never);
    });
    return () => setNavigator(undefined);
  }, [router]);
  return <RouterProvider router={router} />;
}
