import { existsSync, readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Hono } from 'hono';
import { getMimeType } from 'hono/utils/mime';
import type { AppEnv } from './app.js';

const escapeAttr = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Inserts `<base href="{base}/">` right after `<head>` so it precedes every relative URL. */
export function injectBase(html: string, base: string): string {
  const tag = `<base href="${escapeAttr(base)}/" />`;
  return /<head[^>]*>/i.test(html)
    ? html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${tag}`)
    : tag + html;
}

const HTML_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  // No framing (clickjacking). A full CSP comes later.
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
};

const wantsHtml = (accept: string | undefined) =>
  accept === undefined || accept === '' || /text\/html|\*\/\*/.test(accept);

/**
 * Routes serving the built SPA from `webDist`. Mount after the API groups at the base path.
 * Returns undefined when `webDist` has no index.html (e.g. the dev server before a build).
 */
export function staticRoutes(webDist: string, base: string): Hono<AppEnv> | undefined {
  const root = resolve(webDist);
  const indexPath = resolve(root, 'index.html');
  if (!existsSync(indexPath)) return undefined;
  const indexHtml = injectBase(readFileSync(indexPath, 'utf8'), base);

  const html = (c: { body: (b: string, init: { headers: Record<string, string> }) => Response }) =>
    c.body(indexHtml, { headers: HTML_HEADERS });

  const web = new Hono<AppEnv>();
  web.get('/healthz', (c) => c.text('ok'));
  web.get('*', async (c) => {
    const raw = c.req.path.slice(base.length);
    if (raw === '' && base) {
      const q = c.req.url.indexOf('?');
      return c.redirect(`${base}/${q >= 0 ? c.req.url.slice(q) : ''}`, 308);
    }
    let rel: string;
    try {
      rel = decodeURIComponent(raw);
    } catch {
      return c.json({ error: 'bad_request' }, 400);
    }
    const notFound = () => c.json({ error: 'not_found' }, 404);
    if (/^\/(api|signalr)(\/|$)/i.test(rel)) return notFound();
    if (rel.includes('\0') || rel.includes('\\') || rel.split('/').includes('..'))
      return notFound();

    if (rel === '/' || rel === '/index.html') return html(c);

    const file = resolve(root, `.${rel}`);
    // `//index.html`, `/index.html/` etc. resolve to the shell too: never serve it without <base>.
    if (file === indexPath) return html(c);
    if (file.startsWith(root + sep)) {
      const info = await stat(file).catch(() => undefined);
      if (info?.isFile()) {
        const headers: Record<string, string> = {
          'Content-Type': getMimeType(file) ?? 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': rel.startsWith('/assets/')
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=3600',
        };
        return c.body(await readFile(file), { headers });
      }
    }
    // Asset-looking paths never fall back to the SPA shell.
    if (extname(rel) !== '' || !wantsHtml(c.req.header('accept'))) return notFound();
    return html(c);
  });
  return web;
}
