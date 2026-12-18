import type { ServiceStatus } from '@arrtemis/server/types';
import { createFileRoute, notFound, Outlet } from '@tanstack/react-router';
import { servicesQuery } from '../../api/services.js';
import { isServiceName } from '../../services/registry.js';
import { AppShell } from '../../shell/AppShell.js';
import { ServiceGate } from '../../shell/ServiceGate.js';

export const Route = createFileRoute('/$service')({
  /**
   * Puts the service and its status (from the cached `['services']` query; `undefined` when the
   * service is not configured) in the route context.
   *
   * Child routes render inside `ServiceGate`, but their loaders run regardless. Every child
   * loader MUST return early, without calling the service, when `status?.state !== 'ok'`: a
   * gated service is unreachable, rejects our credentials, or is an unsupported version.
   */
  beforeLoad: async ({ context, params }) => {
    if (!isServiceName(params.service)) throw notFound();
    const services = await context.queryClient.ensureQueryData(servicesQuery);
    const status: ServiceStatus | undefined = services.find((s) => s.name === params.service);
    return { service: params.service, status };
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
