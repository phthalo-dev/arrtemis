import { setupServer } from 'msw/node';
import { qbitHandlers } from '../mocks/qbit.js';
import { radarrHandlers } from '../mocks/radarr/handlers.js';

/**
 * Shared MSW server. It starts with the mock Radarr library and the mock qBittorrent (so any
 * screen that shows their data has a backend); tests add or override handlers with `server.use(...)`, which reset after
 * each test.
 */
export const server = setupServer(...radarrHandlers, ...qbitHandlers);
