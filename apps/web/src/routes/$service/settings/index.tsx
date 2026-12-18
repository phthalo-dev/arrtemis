import { createFileRoute } from '@tanstack/react-router';
import { serviceRegistry } from '../../../services/registry.js';
import { SectionPlaceholder } from '../../../shell/SectionPlaceholder.js';
import { SettingsLayout, SettingsOverview } from '../../../settings/SettingsLayout.js';

export const Route = createFileRoute('/$service/settings/')({
  component: SettingsIndex,
});

/**
 * Radarr gets real settings; every other service's Settings is still the foundation
 * placeholder (not a 404: Settings is a real section of every app).
 */
function SettingsIndex() {
  const { service } = Route.useRouteContext();
  if (service !== 'radarr') {
    const label =
      serviceRegistry[service].sections.find((x) => x.id === 'settings')?.label ?? 'Settings';
    return <SectionPlaceholder label={label} />;
  }
  return (
    <SettingsLayout>
      <SettingsOverview />
    </SettingsLayout>
  );
}
