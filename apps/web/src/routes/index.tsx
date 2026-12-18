import { createFileRoute, redirect } from '@tanstack/react-router';
import { servicesQuery } from '../api/services.js';
import { serviceRegistry } from '../services/registry.js';
import { AppShell } from '../shell/AppShell.js';
import { NoServices } from '../shell/ServiceGate.js';

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    const services = await context.queryClient.ensureQueryData(servicesQuery);
    // The first healthy service; failing that, the first configured one (it shows why it's down).
    const target = services.find((s) => s.state === 'ok') ?? services[0];
    if (target)
      throw redirect({
        to: '/$service/$section',
        params: { service: target.name, section: serviceRegistry[target.name].sections[0]!.id },
      });
  },
  component: Home,
});

/** Only reached when no service is configured. */
function Home() {
  return (
    <AppShell>
      <NoServices />
    </AppShell>
  );
}
