import { createFileRoute, notFound } from '@tanstack/react-router';
import { serviceRegistry } from '../../services/registry.js';
import { SectionPlaceholder } from '../../shell/SectionPlaceholder.js';

export const Route = createFileRoute('/$service/$section')({
  beforeLoad: ({ context, params }) => {
    const section = serviceRegistry[context.service].sections.find((s) => s.id === params.section);
    if (!section) throw notFound();
    return { section };
  },
  component: Section,
});

function Section() {
  const { section } = Route.useRouteContext();
  return <SectionPlaceholder label={section.label} />;
}
