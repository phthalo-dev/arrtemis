import type { ServiceName, ServiceStatus } from '@arrtemis/server/types';
import { EmptyState, Link } from '@var-ui/react';
import type { ReactNode } from 'react';
import { useServices } from '../api/services.js';
import { serviceRegistry } from '../services/registry.js';
import { gate } from '../styles/app.js';

// TODO(release): confirm the owner/repo of the public GitHub project.
export const README_CONFIG_URL = 'https://github.com/arrtemis/arrtemis#configuration';

const envPrefix: Record<ServiceName, string> = {
  radarr: 'RADARR',
  sonarr: 'SONARR',
  prowlarr: 'PROWLARR',
  qbittorrent: 'QBITTORRENT',
};

/** The env vars that configure a service, for "Not configured" guidance. */
function configVars(name: ServiceName): string {
  const env = envPrefix[name];
  return name === 'qbittorrent'
    ? `${env}_URL, ${env}_USERNAME and ${env}_PASSWORD`
    : `${env}_URL and ${env}_API_KEY`;
}

/** Title and exact message for a service that is configured but not usable. */
export function gateCopy(status: ServiceStatus): { title: string; message: string } | undefined {
  const label = serviceRegistry[status.name].label;
  const env = envPrefix[status.name];
  switch (status.state) {
    case 'ok':
      return undefined;
    case 'unsupported':
      return {
        title: 'Unsupported version',
        message: `${label} ${status.version ?? 'unknown'} isn't supported. arrtemis needs ${label} ${status.minVersion} or newer.`,
      };
    case 'unreachable':
      return {
        title: `${label} is unreachable`,
        message: `Can't reach ${label}. Check ${env}_URL and that ${label} is running.`,
      };
    case 'unauthorized':
      return status.name === 'qbittorrent'
        ? {
            title: 'Login rejected',
            message: `${label} rejected the login. Check ${env}_USERNAME and ${env}_PASSWORD.`,
          }
        : {
            title: 'API key rejected',
            message: `${label} rejected the API key. Check ${env}_API_KEY.`,
          };
  }
}

/** Renders `children` only when `service` is configured and `ok`; otherwise says why not. */
export function ServiceGate({ service, children }: { service: ServiceName; children: ReactNode }) {
  const { data: services } = useServices();
  if (!services) return null;
  const status = services.find((s) => s.name === service);
  if (!status) {
    const label = serviceRegistry[service].label;
    return (
      <div className={gate}>
        <EmptyState
          headingLevel={1}
          title="Not configured"
          description={`${label} isn't configured. Set ${configVars(service)}, then restart arrtemis.`}
        />
      </div>
    );
  }
  const copy = gateCopy(status);
  if (!copy) return children;
  return (
    <div className={gate}>
      <EmptyState headingLevel={1} title={copy.title} description={copy.message} />
    </div>
  );
}

/** Shown at `/` when the server has no services configured at all. */
export function NoServices() {
  return (
    <div className={gate}>
      <EmptyState
        headingLevel={1}
        title="No services configured"
        description="Point arrtemis at Radarr, Sonarr, Prowlarr or qBittorrent with environment variables, then restart it."
        action={
          <Link href={README_CONFIG_URL} target="_blank" rel="noreferrer" size="sm">
            Configuration guide
          </Link>
        }
      />
    </div>
  );
}
