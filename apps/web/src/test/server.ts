import { setupServer } from 'msw/node';
import { radarrHandlers } from '../mocks/radarr/handlers.js';

/**
 * Shared MSW server. It starts with the mock Radarr library (so any screen that shows Radarr
 * data has a backend); tests add or override handlers with `server.use(...)`, which reset after
 * each test.
 */
export const server = setupServer(...radarrHandlers);
