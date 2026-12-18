import { createFileRoute, notFound } from '@tanstack/react-router';
import { Text } from '@var-ui/react';
import { serviceRegistry } from '../../services/registry.js';
import { page, pageTitle } from '../../styles/app.js';

export const Route = createFileRoute('/$service/$section')({
  beforeLoad: ({ context, params }) => {
    const section = serviceRegistry[context.service].sections.find((s) => s.id === params.section);
    if (!section) throw notFound();
    return { section };
  },
  component: SectionPlaceholder,
});

/** Foundation placeholder: every section is its title and a quiet note until it is built. */
function SectionPlaceholder() {
  const { section } = Route.useRouteContext();
  return (
    <div className={page}>
      <h1 className={pageTitle}>{section.label}</h1>
      <Text size="sm" tone="secondary">
        Coming soon
      </Text>
    </div>
  );
}
