import { arrtemisDark, arrtemisLight } from '@arrtemis/theme';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { DesignSystemProvider, IconProvider, ToastProvider } from '@var-ui/react';
import { defaultIcons } from '@var-ui/icons';
import { useEffect } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { basePath } from './api/basePath.js';
import { setNavigator, setUpstreamUnauthorizedHandler } from './api/http.js';
import { servicesQuery } from './api/services.js';
import { routeTree } from './routeTree.gen.js';
import { ServerError } from './shell/ServerError.js';
import { useResolvedTheme, useThemePreference } from './theme/useThemePreference.js';

export function createAppRouter(opts: { history?: RouterHistory; queryClient?: QueryClient } = {}) {
  const queryClient =
    opts.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
  return createRouter({
    routeTree,
    history: opts.history,
    basepath: basePath() || '/',
    context: { queryClient },
    defaultPreload: 'intent',
    defaultErrorComponent: ServerError,
    scrollRestoration: true,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
}

/** A path inside the app (`/radarr/movies`), as opposed to an external URL. */
const isAppPath = (href: string) => href.startsWith('/') && !href.startsWith('//');

/**
 * Providers sit outside the router so that error states (which replace a route's component)
 * still get the theme, icons and query client.
 */
export function App({ router }: { router: AppRouter }) {
  const { queryClient } = router.options.context;
  const [preference] = useThemePreference();
  const mode = useResolvedTheme(preference);

  useEffect(() => {
    // arrtemis' own 401 means the session is gone: drop everything cached for it (the next
    // user must not see this one's data) so the login gate re-checks.
    setNavigator(
      (href) => {
        queryClient.clear();
        void router.navigate({ href });
      },
      () => router.state.location.href,
    );
    // A service rejected arrtemis' credentials: refetch statuses so its gate shows.
    setUpstreamUnauthorizedHandler(
      () => void queryClient.invalidateQueries({ queryKey: servicesQuery.queryKey }),
    );
    return () => {
      setNavigator(undefined);
      setUpstreamUnauthorizedHandler(undefined);
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <DesignSystemProvider
        applyToDocument
        colorMode={mode}
        customTheme={mode === 'dark' ? arrtemisDark : arrtemisLight}
      >
        <IconProvider icons={defaultIcons}>
          {/* Var UI links (react-aria) navigate through the router instead of reloading. */}
          <ToastProvider>
            <AriaRouterProvider
              navigate={(href) => void router.navigate({ href })}
              useHref={(href) =>
                isAppPath(href) ? router.buildLocation({ href } as never).publicHref : href
              }
            >
              <RouterProvider router={router} />
            </AriaRouterProvider>
          </ToastProvider>
        </IconProvider>
      </DesignSystemProvider>
    </QueryClientProvider>
  );
}
