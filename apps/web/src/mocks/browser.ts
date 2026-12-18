import { setupWorker } from 'msw/browser';
import { handlers } from './handlers.js';
import { signalrHandlers } from './signalr.js';

export { MockTools } from './MockTools.js';

/** Starts the in-browser mock backend. Only ever imported when `MODE === 'mock'`. */
export async function startMocks(): Promise<void> {
  const worker = setupWorker(...handlers, ...signalrHandlers);
  await worker.start({
    onUnhandledRequest: 'bypass',
    quiet: false,
    serviceWorker: { url: `${import.meta.env.BASE_URL}mockServiceWorker.js` },
  });
}
