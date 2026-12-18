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
