export const SCENARIOS = [
  'default',
  'radarr-down',
  'sonarr-bad-key',
  'qbit-bad-login',
  'prowlarr-old-version',
  'no-services',
  'slow',
  'session-expired',
] as const;

export type Scenario = (typeof SCENARIOS)[number];

export const SCENARIO_STORAGE_KEY = 'arrtemis:mock-scenario';

export const isScenario = (v: unknown): v is Scenario =>
  typeof v === 'string' && (SCENARIOS as readonly string[]).includes(v);

/**
 * Which scenario to run: a valid `?mock=` URL param wins, then the stored one, else `default`.
 * Unknown names are ignored rather than trusted.
 */
export function resolveScenario(search: string, stored: string | null): Scenario {
  const fromUrl = new URLSearchParams(search).get('mock');
  if (isScenario(fromUrl)) return fromUrl;
  return isScenario(stored) ? stored : 'default';
}
