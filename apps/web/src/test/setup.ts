import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server.js';

// Node's own Web Storage global (undefined without --localstorage-file) shadows jsdom's.
const dom = (globalThis as unknown as { jsdom: { window: Window } }).jsdom;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: dom.window.localStorage,
});

// Not implemented in jsdom; the router calls it on navigation.
window.scrollTo = () => {};

// jsdom has no matchMedia; DesignSystemProvider and useThemePreference read it.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  localStorage.clear();
  document.querySelectorAll('base').forEach((b) => b.remove());
  window.history.replaceState(null, '', '/');
});
afterAll(() => server.close());
