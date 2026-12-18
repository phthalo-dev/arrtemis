import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';

export const LOGIN_BODY_LIMIT = 4 * 1024;
export const PROXY_BODY_LIMIT = 100 * 1024 * 1024;

/**
 * Rejects bodies over `maxSize` bytes with 413 {error:'payload_too_large'}: up front from
 * Content-Length, or while reading a chunked body (before any handler parses it).
 */
export const limitBody = (maxSize: number): MiddlewareHandler =>
  bodyLimit({ maxSize, onError: (c) => c.json({ error: 'payload_too_large' }, 413) });
