import { createFileRoute, notFound } from '@tanstack/react-router';
import { lazy } from 'react';

// `import.meta.env.DEV` is replaced at build time, so in production the dynamic import (and the
// harness plus its fixture JSON) is dead code and never reaches the bundle.
const DevHarness = import.meta.env.DEV
  ? lazy(() => import('../../settings/provider/DevHarness.js'))
  : null;

export const Route = createFileRoute('/dev/provider-form')({
  beforeLoad: () => {
    if (!DevHarness) throw notFound();
  },
  component: () => (DevHarness ? <DevHarness /> : null),
});
