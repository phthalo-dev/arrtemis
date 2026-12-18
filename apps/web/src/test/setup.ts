import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { resetRadarr } from '../mocks/radarr/handlers.js';
import { server } from './server.js';

// The shell opens SignalR connections to ok services; jsdom tests never talk to a real hub.
vi.mock('@microsoft/signalr', () => {
  class HubConnectionBuilder {
    withUrl = () => this;
    withAutomaticReconnect = () => this;
    configureLogging = () => this;
    build = () => ({
      on() {},
      onreconnected() {},
      start: () => Promise.resolve(),
      stop: () => Promise.resolve(),
    });
  }
  return {
    HubConnectionBuilder,
    HttpTransportType: { WebSockets: 1 },
    LogLevel: { Warning: 3 },
  };
});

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

// jsdom's <dialog> has no showModal/close; Var UI's Dialog and CommandPalette call them.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.show ??= HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};

// jsdom has no Popover API; Var UI's toasts, menus and popovers call it.
HTMLElement.prototype.showPopover ??= function showPopover(this: HTMLElement) {
  this.setAttribute('data-popover-open', '');
};
HTMLElement.prototype.hidePopover ??= function hidePopover(this: HTMLElement) {
  this.removeAttribute('data-popover-open');
};
HTMLElement.prototype.togglePopover ??= function togglePopover(this: HTMLElement) {
  const open = !this.hasAttribute('data-popover-open');
  if (open) this.showPopover();
  else this.hidePopover();
  return open;
};

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetRadarr();
  localStorage.clear();
  document.querySelectorAll('base').forEach((b) => b.remove());
  window.history.replaceState(null, '', '/');
});
afterAll(() => server.close());
