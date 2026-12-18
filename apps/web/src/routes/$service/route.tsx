import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';
import { servicesQuery } from '../../api/services.js';
import { isServiceName } from '../../services/registry.js';
import { AppShell } from '../../shell/AppShell.js';
import { ServiceGate } from '../../shell/ServiceGate.js';

export const Route = createFileRoute('/$service')({
  beforeLoad: async ({ context, params }) => {
    if (!isServiceName(params.service)) throw notFound();
    await context.queryClient.ensureQueryData(servicesQuery);
    return { service: params.service };
  },
  component: ServiceLayout,
});

function ServiceLayout() {
  const { service } = Route.useRouteContext();
  return (
    <AppShell>
      <ServiceGate service={service}>
        <Outlet />
      </ServiceGate>
    </AppShell>
  );
}
