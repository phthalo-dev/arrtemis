import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefCallback,
} from 'react';
import { useRegisterCommands } from '../commands/registry.js';

export interface UseListKeyboardOptions {
  count: number;
  onOpen: (index: number) => void;
  /**
   * Stable identity of the item at `index` (an entity id). Focus follows the item, not the
   * position, so it survives a refetch that reorders or inserts items. @default the index
   */
  getKey?: (index: number) => string;
  /** `grid`: ↑/↓ move a row, ←/→ move one. @default list */
  layout?: 'list' | 'grid';
  /**
   * Registers `j` (next), `k` (previous) and Enter (open) as commands, so they show in ⌘K and
   * on the `?` sheet: `"<group>: Next <noun>"`.
   */
  commands: { group: string; noun: string };
}

export interface ListItemProps {
  tabIndex: number;
  'data-list-index': number;
  'data-key': string;
}

/** Containers that own their own keys: j/k must not steal from them. */
const OWN_KEYS = '[role="menu"], [role="listbox"], [role="dialog"], [popover]';

/**
 * True when no popup, menu or dialog holds focus, so a page's single-key shortcuts may fire.
 * (Text fields and open modal dialogs are already excluded by the shortcut layer.) Reads the DOM
 * at key time; use it as a command's `when`.
 */
export function isIdle(): boolean {
  const a = document.activeElement;
  return !a || a === document.body || !a.closest(OWN_KEYS);
}

/**
 * Keyboard navigation for a list or grid of items, with real DOM focus on the items and a roving
 * `tabIndex` (one item is tabbable; Tab enters the list on it).
 *
 * - `j`/`k` (anywhere outside a text field or popup) and ↑/↓ (inside the list) move; in a grid,
 *   ←/→ move one and ↑/↓ a row. Home/End jump to the ends. Enter opens. Esc leaves the list.
 * - Moving focus updates only the two items involved (their `tabIndex`), not React state of
 *   every item, so a long memoized list doesn't re-render.
 *
 * Spread `containerProps` on the element that wraps the items and `getItemProps(i)` on each item.
 */
export function useListKeyboard({
  count,
  onOpen,
  getKey,
  layout = 'list',
  commands,
}: UseListKeyboardOptions) {
  const container = useRef<HTMLElement | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusedKeyRef = useRef<string | null>(null);
  const lastIndex = useRef(0);
  /** Focus was in the list and hasn't been moved elsewhere (by the user) since. */
  const hadFocus = useRef(false);

  const latest = useRef({ count, onOpen, getKey, layout });
  latest.current = { count, onOpen, getKey, layout };

  const keyAt = useCallback((i: number) => {
    const { getKey } = latest.current;
    return getKey ? getKey(i) : String(i);
  }, []);

  const indexOf = useCallback(
    (key: string | null) => {
      if (key === null) return -1;
      for (let i = 0; i < latest.current.count; i++) if (keyAt(i) === key) return i;
      return -1;
    },
    [keyAt],
  );

  const remember = useCallback((key: string, index: number) => {
    lastIndex.current = index;
    if (focusedKeyRef.current === key) return;
    focusedKeyRef.current = key;
    setFocusedKey(key);
  }, []);

  const focusIndex = useCallback(
    (index: number, { scroll = true }: { scroll?: boolean } = {}) => {
      const { count } = latest.current;
      if (!count) return;
      const i = Math.max(0, Math.min(count - 1, index));
      remember(keyAt(i), i);
      const root = container.current;
      const el = root?.querySelector<HTMLElement>(`[data-list-index="${i}"]`);
      if (!root || !el) return;
      root.querySelectorAll<HTMLElement>('[data-list-index][tabindex="0"]').forEach((other) => {
        if (other !== el) other.tabIndex = -1;
      });
      el.tabIndex = 0;
      el.focus({ preventScroll: true });
      if (scroll) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    },
    [keyAt, remember],
  );

  /** The focused item's index now; if it disappeared, its old position. */
  const currentIndex = useCallback(() => {
    const i = indexOf(focusedKeyRef.current);
    return i >= 0 ? i : focusedKeyRef.current === null ? -1 : lastIndex.current;
  }, [indexOf]);

  const move = useCallback(
    (delta: number) => {
      const cur = currentIndex();
      focusIndex(cur < 0 ? 0 : cur + delta);
    },
    [currentIndex, focusIndex],
  );

  const open = useCallback(() => {
    const i = currentIndex();
    if (i >= 0 && i < latest.current.count) latest.current.onOpen(i);
  }, [currentIndex]);

  /** Items per row in a grid, measured from layout (the items sharing the first one's top). */
  const columns = useCallback(() => {
    const items = container.current?.querySelectorAll<HTMLElement>('[data-list-index]');
    if (!items?.length) return 1;
    const top = items[0]!.offsetTop;
    let n = 0;
    while (n < items.length && items[n]!.offsetTop === top) n++;
    return Math.max(1, n);
  }, []);

  const containerProps = useMemo(
    () => ({
      ref: ((el: HTMLElement | null) => {
        container.current = el;
      }) as RefCallback<HTMLElement>,
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (!(e.target as Element).closest?.('[data-list-index]')) return;
        const grid = latest.current.layout === 'grid';
        const row = grid ? columns() : 1;
        const step: Record<string, () => void> = {
          ArrowDown: () => move(row),
          ArrowUp: () => move(-row),
          Home: () => focusIndex(0),
          End: () => focusIndex(latest.current.count - 1),
          Escape: () => (e.target as HTMLElement).blur(),
          ...(grid ? { ArrowRight: () => move(1), ArrowLeft: () => move(-1) } : {}),
        };
        const fn = step[e.key];
        if (!fn) return;
        e.preventDefault();
        fn();
      },
      // Focus moved somewhere else in the page: the list no longer owns it. A blur to nowhere
      // (a re-rendered node the browser dropped focus from) is judged a moment later, after the
      // restore below has had its chance.
      onBlur: (e: FocusEvent<HTMLElement>) => {
        const next = e.relatedTarget as Node | null;
        if (next) {
          hadFocus.current = !!container.current?.contains(next);
          return;
        }
        setTimeout(() => {
          const a = document.activeElement;
          if (!a || a === document.body) hadFocus.current = false;
          else hadFocus.current = !!container.current?.contains(a);
        }, 0);
      },
      // Clicks and Tab move focus too; keep the roving position in step.
      onFocus: (e: FocusEvent<HTMLElement>) => {
        hadFocus.current = true;
        const item = (e.target as Element).closest?.<HTMLElement>('[data-list-index]');
        if (!item || item !== e.target) return;
        const i = Number(item.dataset.listIndex);
        container.current
          ?.querySelectorAll<HTMLElement>('[data-list-index][tabindex="0"]')
          .forEach((other) => {
            if (other !== item) other.tabIndex = -1;
          });
        item.tabIndex = 0;
        remember(keyAt(i), i);
      },
    }),
    [columns, focusIndex, keyAt, move, remember],
  );

  // Safety net: if a commit left focus on nothing while the list had it (a browser blurs a node
  // React moves), put it back on the remembered item, without scrolling.
  useLayoutEffect(() => {
    const a = document.activeElement;
    if (a && a !== document.body) return;
    const key = focusedKeyRef.current;
    if (!hadFocus.current || key === null || indexOf(key) < 0) return;
    const el = container.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    el?.focus({ preventScroll: true });
  });

  const getItemProps = useCallback(
    (index: number): ListItemProps => {
      const key = keyAt(index);
      const focused = focusedKeyRef.current;
      const tabbable = focused === null || indexOf(focused) < 0 ? index === 0 : key === focused;
      return { tabIndex: tabbable ? 0 : -1, 'data-list-index': index, 'data-key': key };
    },
    [indexOf, keyAt],
  );

  const onItem = () =>
    !!container.current &&
    !!document.activeElement?.closest('[data-list-index]') &&
    container.current.contains(document.activeElement);

  const { group, noun } = commands;
  useRegisterCommands(
    [
      {
        id: `list:${group}:next`,
        title: `${group}: Next ${noun}`,
        group,
        shortcut: 'j',
        when: isIdle,
        run: () => move(1),
      },
      {
        id: `list:${group}:previous`,
        title: `${group}: Previous ${noun}`,
        group,
        shortcut: 'k',
        when: isIdle,
        run: () => move(-1),
      },
      {
        id: `list:${group}:open`,
        title: `${group}: Open ${noun}`,
        group,
        shortcut: 'enter',
        when: onItem,
        run: open,
      },
    ],
    [group, noun, move, open],
  );

  return {
    focusedIndex: indexOf(focusedKey),
    focusIndex,
    move,
    open,
    containerProps,
    getItemProps,
  };
}
