import type { ServiceState } from '@arrtemis/server/types';
import { SideNav, StatusDot } from '@var-ui/react';
import { useServices } from '../api/services.js';
import { serviceNames, serviceRegistry } from '../services/registry.js';

const stateText: Record<Exclude<ServiceState, 'ok'>, string> = {
  unsupported: 'Unsupported version',
  unreachable: 'Unreachable',
  unauthorized: 'Credentials rejected',
};

const stateTone = {
  unsupported: 'warning',
  unreachable: 'danger',
  unauthorized: 'danger',
} as const;

/**
 * The configured services, in registry order. A healthy service is just its name; one that
 * needs attention carries a small status dot (its state is in the item's description).
 */
export function ServiceSwitcher({ current }: { current?: string }) {
  const { data: services = [] } = useServices();
  const byName = new Map(services.map((s) => [s.name, s]));
  return (
    <SideNav.Section title="Services" role="group" aria-label="Services" selectionStyle="text">
      {serviceNames.flatMap((name) => {
        const status = byName.get(name);
        if (!status) return [];
        const problem = status.state === 'ok' ? undefined : status.state;
        return (
          <SideNav.Item
            key={name}
            label={serviceRegistry[name].label}
            href={`/${name}`}
            selected={name === current}
            aria-description={problem && stateText[problem]}
            endContent={problem && <StatusDot tone={stateTone[problem]} aria-hidden />}
          />
        );
      })}
    </SideNav.Section>
  );
}
