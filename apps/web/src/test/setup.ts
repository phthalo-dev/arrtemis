import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { resetQbit } from '../mocks/qbit.js';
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

// jsdom has no Popover API. Var UI's toasts, menus and popovers call show/hidePopover and open
// from `popovertarget` invokers, following `beforetoggle`/`toggle`; emulate just that much.
// Var UI reads this attribute when `:popover-open` is unsupported; jsdom accepts the selector but
// never matches it, so route it to the attribute too.
const OPEN = 'data-var-ui-popover-open';
const nativeMatches = Element.prototype.matches;
Element.prototype.matches = function matches(this: Element, selector: string) {
  return nativeMatches.call(this, selector.replaceAll(':popover-open', `[${OPEN}]`));
};
function popoverToggle(el: HTMLElement, open: boolean, source?: Element): boolean {
  if (el.hasAttribute(OPEN) === open) return false;
  const [oldState, newState] = open ? ['closed', 'open'] : ['open', 'closed'];
  const before = Object.assign(new Event('beforetoggle', { cancelable: open }), {
    oldState,
    newState,
    source,
  });
  if (!el.dispatchEvent(before)) return false;
  if (open) el.setAttribute(OPEN, '');
  else el.removeAttribute(OPEN);
  el.dispatchEvent(Object.assign(new Event('toggle'), { oldState, newState, source }));
  return true;
}
// The cascade can't match `:popover-open` either, so `[popover]:not(:popover-open)` hides open
// popups (and jsdom won't focus inside them): show the open ones.
const popoverStyle = document.createElement('style');
popoverStyle.textContent = `[popover][${OPEN}] { display: block !important; }`;
document.head.append(popoverStyle);
HTMLElement.prototype.showPopover ??= function showPopover(this: HTMLElement) {
  popoverToggle(this, true);
};
HTMLElement.prototype.hidePopover ??= function hidePopover(this: HTMLElement) {
  popoverToggle(this, false);
};
HTMLElement.prototype.togglePopover ??= function togglePopover(this: HTMLElement) {
  popoverToggle(this, !this.hasAttribute(OPEN));
  return this.hasAttribute(OPEN);
};
// Invokers act after the click has been dispatched (react-aria buttons stop its propagation, so
// listen in the capture phase and defer), unless a handler cancelled it.
document.addEventListener(
  'click',
  (e) => {
    const invoker = (e.target as Element | null)?.closest?.('[popovertarget]');
    const id = invoker?.getAttribute('popovertarget');
    const target = id ? document.getElementById(id) : null;
    if (!invoker || !target) return;
    queueMicrotask(() => {
      if (e.defaultPrevented) return;
      const action = invoker.getAttribute('popovertargetaction') ?? 'toggle';
      const open = action === 'show' || (action === 'toggle' && !target.hasAttribute(OPEN));
      popoverToggle(target, open, invoker);
    });
  },
  true,
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetRadarr();
  resetQbit();
  localStorage.clear();
  document.querySelectorAll('base').forEach((b) => b.remove());
  window.history.replaceState(null, '', '/');
});
afterAll(() => server.close());
