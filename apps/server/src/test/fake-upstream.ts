import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';

export interface FakeUpstream {
  url: string;
  close(): Promise<void>;
  requests: Request[];
}

/**
 * Real HTTP server on 127.0.0.1:0. The handler receives a standard Request
 * (url is `${url}${path+query}`); each received Request is recorded.
 * Recorded requests are clones, so `await req.text()` yields the body.
 */
export async function startFakeUpstream(
  handler: (req: Request) => Response | Promise<Response>,
): Promise<FakeUpstream> {
  const requests: Request[] = [];
  let origin = '';

  const toRequest = async (inc: IncomingMessage): Promise<Request> => {
    const chunks: Buffer[] = [];
    for await (const chunk of inc) chunks.push(chunk as Buffer);
    const headers = new Headers();
    for (const [k, v] of Object.entries(inc.headers)) {
      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
    }
    const method = inc.method ?? 'GET';
    const body =
      chunks.length && method !== 'GET' && method !== 'HEAD' ? Buffer.concat(chunks) : undefined;
    return new Request(`${origin}${inc.url ?? '/'}`, { method, headers, body });
  };

  const server = createServer((inc, out) => {
    void (async () => {
      try {
        const req = await toRequest(inc);
        requests.push(req.clone());
        const res = await handler(req);
        const headers: Record<string, string> = {};
        res.headers.forEach((v, k) => (headers[k] = v));
        out.writeHead(res.status, headers);
        if (res.body) Readable.fromWeb(res.body as never).pipe(out);
        else out.end();
      } catch {
        out.statusCode = 500;
        out.end();
      }
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url: origin,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
