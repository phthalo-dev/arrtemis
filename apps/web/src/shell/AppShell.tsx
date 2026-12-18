import { useParams, useRouterState } from '@tanstack/react-router';
import { AppShell as VarAppShell, Button, ColorModeToggle, SideNav, Text } from '@var-ui/react';
import type { ReactNode } from 'react';
import { useServices } from '../api/services.js';
import { useSession } from '../api/session.js';
import { CommandLayer } from '../commands/CommandLayer.js';
import { useArrLive } from '../live/useArrLive.js';
import { isServiceName, serviceRegistry } from '../services/registry.js';
import { sidebarFooter, wordmark } from '../styles/app.js';
import { useThemePreference } from '../theme/useThemePreference.js';
import { ServiceSwitcher } from './ServiceSwitcher.js';
import { useSignOut, useSignOutFailed } from './useSignOut.js';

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
      <LiveUpdates />
      <CommandLayer />
    </VarAppShell>
  );
}

const ARR_SERVICES = ['radarr', 'sonarr', 'prowlarr'] as const;

/** One SignalR connection per *arr service that is `ok`; gated services are never contacted. */
export function LiveUpdates() {
  const { data: services } = useServices();
  return (
    <>
      {ARR_SERVICES.filter((n) => services?.find((s) => s.name === n)?.state === 'ok').map((n) => (
        <ArrLive key={n} service={n} />
      ))}
    </>
  );
}

function ArrLive({ service }: { service: (typeof ARR_SERVICES)[number] }) {
  useArrLive(service);
  return null;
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
      <SectionItems def={def} current={current} />
    </SideNav.Section>
  );
}

/**
 * Split from `SectionNav` so that following the route re-renders only these items: pages with
 * their own routes (`/radarr/movies/…`, `/radarr/settings/…`) have no `$section` param, so the
 * selected section falls back to the path's second segment.
 */
function SectionItems({
  def,
  current,
}: {
  def: (typeof serviceRegistry)[keyof typeof serviceRegistry];
  current?: string;
}) {
  const segment = useRouterState({ select: (st) => st.location.pathname.split('/')[2] });
  const selected = current ?? segment;
  return def.sections.map((s) => (
    <SideNav.Item key={s.id} label={s.label} href={s.to} selected={s.id === selected} />
  ));
}

function ShellFooter() {
  const [preference, setPreference] = useThemePreference();
  const { data: session } = useSession();
  const signOut = useSignOut();
  const signOutFailed = useSignOutFailed();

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
        <Button size="sm" appearance="ghost" onClick={signOut}>
          Sign out
        </Button>
      )}
      {signOutFailed && (
        <Text size="sm" tone="danger" role="alert">
          Couldn't sign out. Try again.
        </Text>
      )}
    </div>
  );
}
