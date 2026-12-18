import { arrtemisDark, arrtemisLight } from '@arrtemis/theme';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet, redirect } from '@tanstack/react-router';
import { DesignSystemProvider, IconProvider } from '@var-ui/react';
import { defaultIcons } from '@var-ui/icons';
import { hasAccess, sessionQuery } from '../api/session.js';
import { useResolvedTheme, useThemePreference } from '../theme/useThemePreference.js';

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
  component: Root,
  notFoundComponent: () => null,
});

function Root() {
  const { queryClient } = Route.useRouteContext();
  const [preference] = useThemePreference();
  const mode = useResolvedTheme(preference);
  return (
    <QueryClientProvider client={queryClient}>
      <DesignSystemProvider
        applyToDocument
        colorMode={mode}
        customTheme={mode === 'dark' ? arrtemisDark : arrtemisLight}
      >
        <IconProvider icons={defaultIcons}>
          <Outlet />
        </IconProvider>
      </DesignSystemProvider>
    </QueryClientProvider>
  );
}
