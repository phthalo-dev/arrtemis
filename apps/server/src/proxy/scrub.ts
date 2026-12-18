/** Placeholder that replaces secrets in proxied responses (and in config/host redaction). */
export const REDACTED = '********';

/** Headers set on every proxied response: no sniffing, and never a live document on our origin. */
export const PROXY_SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': 'sandbox',
} as const;

/**
 * The byte sequences a secret may appear as in a response: verbatim, and JSON-escaped when that
 * differs (a password containing `"` or `\`). Empty secrets yield nothing.
 */
export function secretNeedles(secrets: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of secrets) {
    if (!s) continue;
    out.add(s);
    const escaped = JSON.stringify(s).slice(1, -1);
    if (escaped) out.add(escaped);
  }
  return [...out];
}

export function scrubText(text: string, needles: readonly string[]): string {
  let out = text;
  for (const n of needles) out = out.split(n).join(REDACTED);
  return out;
}

/** Bodies that may be text and so are scrubbed. Images, video, audio and fonts are left alone. */
export function isScrubbable(contentType: string | null): boolean {
  if (!contentType) return true;
  const type = (contentType.split(';')[0] ?? '').trim().toLowerCase();
  return !/^(image|video|audio|font)\//.test(type);
}

function replaceAll(buf: Buffer, needle: Buffer, replacement: Buffer): Buffer {
  let at = buf.indexOf(needle);
  if (at < 0) return buf;
  const parts: Buffer[] = [];
  let from = 0;
  while (at >= 0) {
    parts.push(buf.subarray(from, at), replacement);
    from = at + needle.length;
    at = buf.indexOf(needle, from);
  }
  parts.push(buf.subarray(from));
  return Buffer.concat(parts);
}

/**
 * Streams `body` through, replacing every needle with `REDACTED` at the byte level, including
 * occurrences split across chunks. Holds back at most `longest needle - 1` bytes at a time.
 */
export function scrubStream(
  body: ReadableStream<Uint8Array>,
  needles: readonly string[],
): ReadableStream<Uint8Array> {
  const bufs = needles.map((n) => Buffer.from(n, 'utf8')).filter((b) => b.length > 0);
  if (bufs.length === 0) return body;
  const keep = Math.max(...bufs.map((b) => b.length)) - 1;
  const replacement = Buffer.from(REDACTED, 'utf8');
  const scrub = (buf: Buffer) => bufs.reduce((acc, n) => replaceAll(acc, n, replacement), buf);
  let carry = Buffer.alloc(0);
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, ctl) {
        const buf = scrub(Buffer.concat([carry, chunk]));
        const cut = Math.max(0, buf.length - keep);
        carry = Buffer.from(buf.subarray(cut));
        if (cut > 0) ctl.enqueue(new Uint8Array(buf.subarray(0, cut)));
      },
      flush(ctl) {
        if (carry.length > 0) ctl.enqueue(new Uint8Array(scrub(carry)));
      },
    }),
  );
}
