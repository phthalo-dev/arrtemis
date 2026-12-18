import type { ServiceName } from '@arrtemis/server/types';

export interface ServiceDefinition {
  name: ServiceName;
  label: string;
  sections: { id: string; label: string; to: string; shortcut?: string }[];
}

/** Each section is `[label, key]`; the key completes the `g <key>` navigation sequence. */
function define(
  name: ServiceName,
  label: string,
  sections: [label: string, key: string][],
): ServiceDefinition {
  return {
    name,
    label,
    sections: sections.map(([sectionLabel, key]) => {
      const id = sectionLabel.toLowerCase();
      return { id, label: sectionLabel, to: `/${name}/${id}`, shortcut: `g ${key}` };
    }),
  };
}

/**
 * Every service arrtemis knows, in switcher order. The foundation's sections are placeholders
 * ("Coming soon"). Shortcuts are `g` sequences relative to the current service.
 */
export const serviceRegistry: Record<ServiceName, ServiceDefinition> = {
  radarr: define('radarr', 'Radarr', [
    ['Movies', 'm'],
    ['Calendar', 'c'],
    ['Activity', 'a'],
    ['Wanted', 'w'],
    ['Settings', 's'],
    ['System', 'y'],
  ]),
  sonarr: define('sonarr', 'Sonarr', [
    ['Series', 'e'],
    ['Calendar', 'c'],
    ['Activity', 'a'],
    ['Wanted', 'w'],
    ['Settings', 's'],
    ['System', 'y'],
  ]),
  prowlarr: define('prowlarr', 'Prowlarr', [
    ['Indexers', 'i'],
    ['Search', 'f'],
    ['Stats', 't'],
    ['History', 'h'],
    ['Settings', 's'],
    ['System', 'y'],
  ]),
  qbittorrent: define('qbittorrent', 'qBittorrent', [
    ['Torrents', 'o'],
    ['RSS', 'r'],
    ['Settings', 's'],
  ]),
};

export const serviceNames = Object.keys(serviceRegistry) as ServiceName[];

export function isServiceName(value: string): value is ServiceName {
  return Object.hasOwn(serviceRegistry, value);
}
