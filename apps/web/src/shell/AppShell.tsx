import { useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from '@tanstack/react-router';
import { AppShell as VarAppShell, Button, ColorModeToggle, SideNav } from '@var-ui/react';
import type { ReactNode } from 'react';
import { useServices } from '../api/services.js';
import { logout, sessionQuery, useSession } from '../api/session.js';
import { isServiceName, serviceRegistry } from '../services/registry.js';
import { sidebarFooter, wordmark } from '../styles/app.js';
import { useThemePreference } from '../theme/useThemePreference.js';
import { ServiceSwitcher } from './ServiceSwitcher.js';

/**
 * The app frame: a quiet sidebar (wordmark, service switcher, the current service's sections,
 * theme and sign-out in the footer) beside the main content.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const params = useParams({ strict: false });
  const service = params.service && isServiceName(params.service) ? params.service : undefined;
  return (
    <VarAppShell
      data-testid="app-shell"
      layout="alt"
      mobileBreakpoint="none"
      sideNav={
        <SideNav
          label="Main"
          header={<SideNav.Heading heading={<span className={wordmark}>arrtemis</span>} />}
          topContent={<ServiceSwitcher current={service} />}
          footer={<ShellFooter />}
        >
          {service && <SectionNav service={service} current={params.section} />}
        </SideNav>
      }
    >
      {children}
    </VarAppShell>
  );
}

/** The current service's sections; hidden while the service is gated (they'd all be the gate). */
function SectionNav({
  service,
  current,
}: {
  service: keyof typeof serviceRegistry;
  current?: string;
}) {
  const { data: services } = useServices();
  if (services?.find((s) => s.name === service)?.state !== 'ok') return null;
  const def = serviceRegistry[service];
  return (
    <SideNav.Section title={def.label}>
      {def.sections.map((s) => (
        <SideNav.Item key={s.id} label={s.label} href={s.to} selected={s.id === current} />
      ))}
    </SideNav.Section>
  );
}

function ShellFooter() {
  const [preference, setPreference] = useThemePreference();
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();

  async function signOut() {
    await logout();
    queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
    await router.navigate({ to: '/login' });
  }

  return (
    <div className={sidebarFooter}>
      <ColorModeToggle
        includeSystem
        size="sm"
        colorMode={preference}
        onColorModeChange={setPreference}
        aria-label="Theme"
      />
      {session?.mode === 'password' && (
        <Button size="sm" appearance="ghost" onClick={() => void signOut()}>
          Sign out
        </Button>
      )}
    </div>
  );
}
