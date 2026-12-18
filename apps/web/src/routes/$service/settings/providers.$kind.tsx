import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy } from 'react';
import type { ProviderKind } from '../../../settings/provider/model.js';

const kinds: ProviderKind[] = [
  'indexer',
  'downloadclient',
  'importlist',
  'notification',
  'metadata',
  'applications',
  'indexerproxy',
];

// Dev-only harness. `import.meta.env.DEV` is replaced at build time, so in production the dynamic
// import is dead code and the component never reaches the bundle (only this small stub does).
const ProviderList = import.meta.env.DEV
  ? lazy(() =>
      import('../../../settings/provider/ProviderList.js').then((m) => ({
        default: m.ProviderList,
      })),
    )
  : null;

export const Route = createFileRoute('/$service/settings/providers/$kind')({
  beforeLoad: ({ params }) => {
    if (!ProviderList || !kinds.includes(params.kind as ProviderKind)) throw notFound();
  },
  component: Page,
});

function Page() {
  const { service } = Route.useRouteContext();
  const { kind } = Route.useParams();
  return ProviderList ? <ProviderList service={service} kind={kind as ProviderKind} /> : null;
}
