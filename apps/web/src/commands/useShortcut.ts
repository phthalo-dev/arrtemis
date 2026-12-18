import { useEffect, useRef } from 'react';

/** Time allowed between the keys of a sequence such as `g m`. */
export const SEQUENCE_TIMEOUT_MS = 1000;

interface Binding {
  steps: string[];
  handler: (e: KeyboardEvent) => void;
  enabled?: () => boolean;
  /** Still fires while a modal dialog is open (the palette and sheet toggles). */
  inModal?: boolean;
}

const bindings = new Set<Binding>();
let buffer: string[] = [];
let lastKeyAt = 0;

/** True on Apple platforms, where `mod` is ⌘; read per call so tests can stub the platform. */
export function isMac(): boolean {
  if (typeof navigator === 'undefined') return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** Key caps for keys whose `KeyboardEvent.key` name is a word. */
const NAMED_KEYS: Record<string, string> = {
  enter: '↵',
  escape: 'Esc',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  backspace: '⌫',
  delete: 'Del',
};

/** Key caps for a combo: `'g m'` → `['G', 'M']`, `'mod+k'` → `['⌘', 'K']` (or `['Ctrl', 'K']`). */
export function shortcutKeys(combo: string): string[] {
  return combo
    .trim()
    .split(/\s+/)
    .flatMap((step) =>
      step.split('+').map((k) => {
        if (k === 'mod') return isMac() ? '⌘' : 'Ctrl';
        if (k === 'shift') return isMac() ? '⇧' : 'Shift';
        if (k in NAMED_KEYS) return NAMED_KEYS[k]!;
        return k.length === 1 ? k.toUpperCase() : k;
      }),
    );
}

const parse = (combo: string) => combo.trim().toLowerCase().split(/\s+/);

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  // jsdom lacks `isContentEditable`, so match the attribute.
  return !!target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
  );
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

function tokenFor(e: KeyboardEvent): string | undefined {
  const mac = isMac();
  const mod = mac ? e.metaKey : e.ctrlKey;
  const other = mac ? e.ctrlKey : e.metaKey;
  const key = e.key.toLowerCase();
  if (mod && !other && !e.altKey) return `mod+${key}`;
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined;
  // A shifted letter is a different key than the bare one (`G` is not `g`); symbols keep theirs.
  if (e.shiftKey && /^[a-z]$/.test(key)) return `shift+${key}`;
  return key;
}

const startsWith = (steps: string[], prefix: string[]) => prefix.every((p, i) => steps[i] === p);

function matches(candidate: string[], modalOpen: boolean) {
  const live = [...bindings].filter(
    (b) => (!b.enabled || b.enabled()) && (!modalOpen || b.inModal),
  );
  return {
    exact: live.filter(
      (b) => b.steps.length === candidate.length && startsWith(b.steps, candidate),
    ),
    prefix: live.some((b) => b.steps.length > candidate.length && startsWith(b.steps, candidate)),
  };
}

function onKeyDown(e: KeyboardEvent) {
  if (e.isComposing || MODIFIER_KEYS.has(e.key)) return;
  // Holding a key must not fire a sequence repeatedly or complete one by itself.
  if (e.repeat) return;
  const token = tokenFor(e);
  const now = Date.now();
  if (now - lastKeyAt > SEQUENCE_TIMEOUT_MS) buffer = [];
  lastKeyAt = now;
  if (!token) {
    buffer = [];
    return;
  }
  // Typing into a field is typing; only `mod+…` combos (the palette) cut through.
  if (isEditable(e.target) && !token.startsWith('mod+')) {
    buffer = [];
    return;
  }
  // Behind an open modal only the bindings that manage modals are live.
  const modalOpen = !!document.querySelector('dialog[open]');
  if (modalOpen) buffer = [];
  let candidate = [...buffer, token];
  let found = matches(candidate, modalOpen);
  if (found.exact.length === 0 && !found.prefix && buffer.length > 0) {
    // The key broke the sequence; it may still start a new one.
    candidate = [token];
    found = matches(candidate, modalOpen);
  }
  if (found.exact.length > 0) {
    buffer = [];
    e.preventDefault();
    found.exact[0]!.handler(e);
  } else if (found.prefix) {
    buffer = candidate;
  } else {
    buffer = [];
  }
}

/** Binds a combo outside React; returns the unbind function. */
export function addShortcut(
  combo: string,
  handler: (e: KeyboardEvent) => void,
  enabled?: () => boolean,
  inModal?: boolean,
): () => void {
  const binding: Binding = { steps: parse(combo), handler, enabled, inModal };
  if (bindings.size === 0) document.addEventListener('keydown', onKeyDown);
  bindings.add(binding);
  return () => {
    bindings.delete(binding);
    // The buffer is left alone: re-registration unbinds everything, and the timeout handles
    // stale sequences.
    if (bindings.size === 0) document.removeEventListener('keydown', onKeyDown);
  };
}

/** Test helper: drops every binding and any half-typed sequence. */
export function resetShortcuts(): void {
  bindings.clear();
  buffer = [];
  lastKeyAt = 0;
  document.removeEventListener('keydown', onKeyDown);
}

/**
 * Binds `combo` (`'mod+k'`, `'?'`, or a sequence like `'g m'`) while mounted. Ignored while
 * focus is in a text field, except `mod+…` combos.
 */
export function useShortcut(
  combo: string,
  handler: (e: KeyboardEvent) => void,
  opts: { enabled?: boolean } = {},
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const enabled = opts.enabled ?? true;
  useEffect(() => {
    if (!enabled) return;
    return addShortcut(combo, (e) => handlerRef.current(e));
  }, [combo, enabled]);
}
