import type { ServiceName } from '@arrtemis/server/types';

export interface ServiceDefinition {
  name: ServiceName;
  label: string;
  sections: { id: string; label: string; to: string; shortcut?: string }[];
}

function define(name: ServiceName, label: string, sections: string[]): ServiceDefinition {
  return {
    name,
    label,
    sections: sections.map((s) => {
      const id = s.toLowerCase();
      return { id, label: s, to: `/${name}/${id}` };
    }),
  };
}

/**
 * Every service arrtemis knows, in switcher order. The foundation's sections are placeholders
 * ("Coming soon"); keyboard shortcuts arrive with the command layer.
 */
export const serviceRegistry: Record<ServiceName, ServiceDefinition> = {
  radarr: define('radarr', 'Radarr', [
    'Movies',
    'Calendar',
    'Activity',
    'Wanted',
    'Settings',
    'System',
  ]),
  sonarr: define('sonarr', 'Sonarr', [
    'Series',
    'Calendar',
    'Activity',
    'Wanted',
    'Settings',
    'System',
  ]),
  prowlarr: define('prowlarr', 'Prowlarr', [
    'Indexers',
    'Search',
    'Stats',
    'History',
    'Settings',
    'System',
  ]),
  qbittorrent: define('qbittorrent', 'qBittorrent', ['Torrents', 'RSS', 'Settings']),
};

export const serviceNames = Object.keys(serviceRegistry) as ServiceName[];

export function isServiceName(value: string): value is ServiceName {
  return Object.hasOwn(serviceRegistry, value);
}
