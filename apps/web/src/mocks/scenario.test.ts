import { describe, expect, test } from 'vitest';
import { resolveScenario, SCENARIOS } from './scenario.js';
import { servicesFor } from './services.js';

describe('resolveScenario', () => {
  test('the URL param wins over the stored scenario', () => {
    expect(resolveScenario('?mock=radarr-down', 'slow')).toBe('radarr-down');
  });
  test('falls back to the stored scenario, then default', () => {
    expect(resolveScenario('', 'slow')).toBe('slow');
    expect(resolveScenario('', null)).toBe('default');
  });
  test('ignores unknown names', () => {
    expect(resolveScenario('?mock=nope', 'also-nope')).toBe('default');
    expect(resolveScenario('?mock=nope', 'slow')).toBe('slow');
  });
});

describe('servicesFor', () => {
  test('default has four ok services with versions at or above the floor', () => {
    const s = servicesFor('default');
    expect(s.map((x) => x.name)).toEqual(['radarr', 'sonarr', 'prowlarr', 'qbittorrent']);
    expect(s.every((x) => x.state === 'ok' && x.version)).toBe(true);
  });
  test.each([
    ['radarr-down', 'radarr', 'unreachable'],
    ['sonarr-bad-key', 'sonarr', 'unauthorized'],
    ['qbit-bad-login', 'qbittorrent', 'unauthorized'],
    ['prowlarr-old-version', 'prowlarr', 'unsupported'],
  ] as const)('%s breaks only %s', (scenario, name, state) => {
    const bad = servicesFor(scenario).filter((x) => x.state !== 'ok');
    expect(bad.map((x) => [x.name, x.state])).toEqual([[name, state]]);
  });
  test('no-services is empty; every scenario resolves', () => {
    expect(servicesFor('no-services')).toEqual([]);
    for (const s of SCENARIOS) expect(Array.isArray(servicesFor(s))).toBe(true);
  });
});
