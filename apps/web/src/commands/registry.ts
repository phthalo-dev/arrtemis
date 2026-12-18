import { useEffect, useSyncExternalStore } from 'react';
import { addShortcut, resetShortcuts } from './useShortcut.js';

export interface Command {
  id: string;
  title: string;
  group: string;
  keywords?: string[];
  /** e.g. `'g m'`, `'mod+k'`, `'?'`. Display and binding. */
  shortcut?: string;
  /**
   * Gates the keyboard shortcut (and its hint) only; the command is always listed in the
   * palette. Lets several commands share a combo, each live for one service.
   */
  when?: () => boolean;
  /** Shortcut keeps working while a modal dialog is open (to swap modals). */
  allowInModal?: boolean;
  run: () => void;
}

const entries = new Map<symbol, Command[]>();
const listeners = new Set<() => void>();
let snapshot: Command[] = [];

function commit() {
  snapshot = [...entries.values()].flat();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export const getCommands = () => snapshot;

export function useCommands(): Command[] {
  return useSyncExternalStore(subscribe, getCommands, getCommands);
}

/** Test helper: forgets every command and shortcut binding. */
export function resetCommandRegistry(): void {
  entries.clear();
  resetShortcuts();
  commit();
}

/** Registers `cmds` (and their shortcuts) while the caller is mounted; re-registers on `deps`. */
export function useRegisterCommands(cmds: Command[], deps: unknown[]): void {
  useEffect(() => {
    const key = Symbol('commands');
    entries.set(key, cmds);
    const unbind = cmds.flatMap((c) =>
      c.shortcut ? [addShortcut(c.shortcut, () => c.run(), c.when, c.allowInModal)] : [],
    );
    commit();
    return () => {
      unbind.forEach((u) => u());
      entries.delete(key);
      commit();
    };
    // `cmds` is rebuilt every render; callers list what it actually depends on.
  }, deps);
}
