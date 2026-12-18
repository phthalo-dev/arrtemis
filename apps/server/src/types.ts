// Shared with the web app via `@arrtemis/server/types`. Keep free of runtime Node-only imports.
import type { ServiceName } from './config.js';
import { compareVersions } from './version.js';

export type { ServiceName };

export type ServiceState = 'ok' | 'unsupported' | 'unreachable' | 'unauthorized';

export interface ServiceStatus {
  name: ServiceName;
  state: ServiceState;
  /** As reported by the app. */
  version?: string;
  /** The supported floor. */
  minVersion: string;
}

export const MIN_VERSIONS: Record<ServiceName, string> = {
  radarr: '5.0.0',
  sonarr: '4.0.0',
  prowlarr: '1.0.0',
  qbittorrent: '5.0.0',
};

export function isSupported(name: ServiceName, version: string): boolean {
  const c = compareVersions(version, MIN_VERSIONS[name]);
  return c !== undefined && c >= 0;
}
