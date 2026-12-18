import { useCallback, useSyncExternalStore } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'arrtemis:theme';
const DEFAULT: ThemePreference = 'system';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const listeners = new Set<() => void>();
/** Used when storage is blocked (private mode), so a choice still lasts for the page. */
let fallback: ThemePreference = DEFAULT;
const emit = () => listeners.forEach((l) => l());

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'dark' || v === 'light' || v === 'system' ? v : DEFAULT;
  } catch {
    return fallback;
  }
}

function subscribePreference(cb: () => void) {
  listeners.add(cb);
  // Other tabs.
  const onStorage = (e: StorageEvent) => e.key === THEME_STORAGE_KEY && cb();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener('storage', onStorage);
  };
}

function subscribeSystem(cb: () => void) {
  const mql = window.matchMedia(DARK_QUERY);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
}

const systemIsDark = () => window.matchMedia(DARK_QUERY).matches;

/** The stored preference (`localStorage['arrtemis:theme']`, default `'system'`) and a setter. */
export function useThemePreference(): [ThemePreference, (v: ThemePreference) => void] {
  const pref = useSyncExternalStore(subscribePreference, readPreference, () => DEFAULT);
  const set = useCallback((v: ThemePreference) => {
    fallback = v;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, v);
    } catch {
      // Storage blocked: `fallback` keeps the choice for this page.
    }
    emit();
  }, []);
  return [pref, set];
}

/** `pref` resolved to a concrete theme; `'system'` follows `prefers-color-scheme` live. */
export function useResolvedTheme(pref: ThemePreference): ResolvedTheme {
  const dark = useSyncExternalStore(subscribeSystem, systemIsDark, () => true);
  return pref === 'system' ? (dark ? 'dark' : 'light') : pref;
}
