import './typestyles-entry.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, createAppRouter } from './router.js';

// `pnpm dev:mock` only: swap the backend for an in-browser MSW worker. The mode check is
// replaced at build time, so production bundles never contain the import.
let MockTools: typeof import('./mocks/browser.js').MockTools | undefined;
if (import.meta.env.MODE === 'mock') {
  const mocks = await import('./mocks/browser.js');
  await mocks.startMocks();
  MockTools = mocks.MockTools;
}

const router = createAppRouter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App router={router} />
    {MockTools && <MockTools queryClient={router.options.context.queryClient} />}
  </StrictMode>,
);
