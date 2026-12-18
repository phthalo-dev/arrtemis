/**
 * The path the app is mounted at, without a trailing slash (`''` at the root, `'/arrtemis'`
 * under a sub-path). In production the server injects `<base href>` (Task 16); in dev there is
 * no `<base>` and Vite's `BASE_URL` applies. Used for the router `basepath` and by `apiFetch`.
 */
export function basePath(): string {
  const raw = document.querySelector('base[href]')
    ? new URL(document.baseURI).pathname
    : import.meta.env.BASE_URL;
  // A relative build base ('./') means "wherever the page is", which is the root without <base>.
  if (!raw.startsWith('/')) return '';
  return raw.replace(/\/+$/, '');
}

/** `window.location` as a path relative to the base path, e.g. `/movies?sort=title`. */
export function currentAppPath(): string {
  const base = basePath();
  const { pathname, search, hash } = window.location;
  const rel = base && pathname.startsWith(base) ? pathname.slice(base.length) || '/' : pathname;
  return rel + search + hash;
}
