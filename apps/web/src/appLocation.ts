/**
 * A same-app redirect target (`/movies?sort=title`), or undefined when the value is missing or
 * could leave the app (`//evil.example`, `https://…`, `javascript:`).
 */
export function safeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//'))
    return undefined;
  if (value.includes('\\')) return undefined;
  return value;
}

/** Router navigation options for an app path, independent of the base path. */
export function appLocation(path: string) {
  const url = new URL(path, 'http://app.invalid');
  return {
    to: url.pathname,
    search: Object.fromEntries(url.searchParams),
    hash: url.hash.slice(1) || undefined,
  };
}
