import { designTokens, typestyles } from '@var-ui/core';
import type { QueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useRegisterCommands, type Command } from '../commands/registry.js';
import { resetProviders } from './providers.js';
import { SCENARIOS, type Scenario } from './scenario.js';
import { getScenario, setScenario, subscribeScenario } from './store.js';

const t = designTokens;
const badge = typestyles.style('arrtemis-mock-badge', {
  position: 'fixed',
  bottom: t.space.sm,
  right: t.space.sm,
  zIndex: 1000,
  pointerEvents: 'none',
  paddingBlock: t.space.xs,
  paddingInline: t.space.sm,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  backgroundColor: t.color.background.surface,
  border: `1px solid ${t.color.border.default}`,
  borderRadius: t.radius.lg,
});

const LABELS: Record<Scenario, string> = {
  default: 'Mock: default (all services ok)',
  'radarr-down': 'Mock: Radarr unreachable',
  'sonarr-bad-key': 'Mock: Sonarr API key rejected',
  'qbit-bad-login': 'Mock: qBittorrent login rejected',
  'prowlarr-old-version': 'Mock: Prowlarr unsupported version',
  'no-services': 'Mock: no services configured',
  slow: 'Mock: slow responses (1.5 s)',
  'session-expired': 'Mock: expire session on next request',
};

/** Mock-mode chrome: a "Mock data" badge and palette commands that switch the scenario. */
export function MockTools({ queryClient }: { queryClient: QueryClient }) {
  const scenario = useSyncExternalStore(subscribeScenario, getScenario, getScenario);

  const apply = (next: Scenario) => {
    setScenario(next);
    void queryClient.invalidateQueries();
  };
  const cmds: Command[] = [
    ...SCENARIOS.filter((s) => s !== 'default').map((s) => ({
      id: `mock:${s}`,
      title: LABELS[s],
      group: 'Mock',
      keywords: ['mock', s],
      run: () => apply(s),
    })),
    {
      id: 'mock:reset',
      title: 'Mock: reset',
      group: 'Mock',
      keywords: ['mock', 'default', 'reset'],
      run: () => {
        resetProviders();
        apply('default');
      },
    },
  ];
  useRegisterCommands(cmds, []);

  return <div className={badge}>Mock data · {scenario}</div>;
}
