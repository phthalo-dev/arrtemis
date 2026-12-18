import type { ServiceStatus } from '@arrtemis/server/types';
import type { Scenario } from './scenario.js';

const base = [
  { name: 'radarr', state: 'ok', version: '5.14.0.9383', minVersion: '5.0.0' },
  { name: 'sonarr', state: 'ok', version: '4.0.9.2244', minVersion: '4.0.0' },
  { name: 'prowlarr', state: 'ok', version: '1.28.2.4885', minVersion: '1.0.0' },
  { name: 'qbittorrent', state: 'ok', version: '5.0.4', minVersion: '5.0.0' },
] satisfies ServiceStatus[];

/** What `GET /api/services` reports in a scenario. */
export function servicesFor(scenario: Scenario): ServiceStatus[] {
  switch (scenario) {
    case 'no-services':
      return [];
    case 'radarr-down':
      return base.map((s) =>
        s.name === 'radarr' ? { name: s.name, state: 'unreachable', minVersion: s.minVersion } : s,
      );
    case 'sonarr-bad-key':
      return base.map((s) => (s.name === 'sonarr' ? { ...s, state: 'unauthorized' } : s));
    case 'qbit-bad-login':
      return base.map((s) => (s.name === 'qbittorrent' ? { ...s, state: 'unauthorized' } : s));
    case 'prowlarr-old-version':
      return base.map((s) =>
        s.name === 'prowlarr' ? { ...s, state: 'unsupported', version: '0.4.1.1234' } : s,
      );
    default:
      return base;
  }
}
