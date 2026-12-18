import { createFileRoute, redirect } from '@tanstack/react-router';
import { serviceRegistry } from '../../services/registry.js';

/** `/radarr` → `/radarr/movies`: a service opens on its first section. */
export const Route = createFileRoute('/$service/')({
  beforeLoad: ({ context }) => {
    throw redirect({
      to: '/$service/$section',
      params: {
        service: context.service,
        section: serviceRegistry[context.service].sections[0]!.id,
      },
    });
  },
});
