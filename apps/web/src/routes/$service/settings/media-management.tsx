import { createFileRoute, notFound } from '@tanstack/react-router';
import { MediaManagementForm } from '../../../radarr/MediaManagementForm.js';
import { SettingsLayout } from '../../../settings/SettingsLayout.js';

export const Route = createFileRoute('/$service/settings/media-management')({
  beforeLoad: ({ context }) => {
    if (context.service !== 'radarr') throw notFound();
  },
  component: () => (
    <SettingsLayout>
      <MediaManagementForm />
    </SettingsLayout>
  ),
});
