import './typestyles-entry.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, createAppRouter } from './router.js';

// `pnpm dev:mock` only: swap the backend for an in-browser MSW worker. The mode check is
// replaced at build time, so production bundles never contain the import.
let MockTools: typeof import('./mocks/browser.js').MockTools | undefined;
if (import.meta.env.MODE === 'mock') {
  const mocks = await import('./mocks/browser.js');
  try {
    await mocks.startMocks();
  } catch (err) {
    // Without the worker every request would hit a backend that isn't running. Say so plainly
    // instead of leaving a blank page (embedded browsers and private windows often lack it).
    document.getElementById('root')!.textContent =
      'Mock mode needs service workers, which this browser blocked. Open ' +
      location.origin +
      ' in a regular Chrome, Safari or Firefox window.';
    throw err;
  }
  MockTools = mocks.MockTools;
}

const router = createAppRouter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App router={router} />
    {MockTools && <MockTools queryClient={router.options.context.queryClient} />}
  </StrictMode>,
);
