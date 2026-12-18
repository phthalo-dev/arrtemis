import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { handleListenError, installShutdown } from './lifecycle.js';

const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise<void>((r) => s.close(() => r()));
  }
});

async function listen(port = 0): Promise<Server> {
  const s = createServer((_req, res) => res.end('ok'));
  servers.push(s);
  await new Promise<void>((resolve, reject) => {
    s.once('error', reject);
    s.listen(port, '127.0.0.1', () => resolve());
  });
  return s;
}

test('shutdown closes the server and the extra closers, then exits 0', async () => {
  const server = await listen();
  const exit = vi.fn();
  const closer = vi.fn();
  const shutdown = installShutdown(server, [closer], { exit, signals: [] });
  shutdown('SIGTERM');
  shutdown('SIGINT'); // a second signal does not start a second shutdown
  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
  expect(closer).toHaveBeenCalledTimes(1);
  expect(server.listening).toBe(false);
});

test('shutdown that does not finish in time exits 1', async () => {
  const server = await listen();
  // A request that never ends keeps the connection busy, so close() cannot finish.
  server.removeAllListeners('request');
  server.on('request', () => {});
  const port = (server.address() as AddressInfo).port;
  void fetch(`http://127.0.0.1:${port}/`).catch(() => {});
  await new Promise((r) => setTimeout(r, 50));
  const exit = vi.fn();
  const shutdown = installShutdown(server, [], { exit, timeoutMs: 100, signals: [] });
  shutdown('SIGTERM');
  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
});

test('SIGTERM and SIGINT handlers are installed', async () => {
  const server = await listen();
  const exit = vi.fn();
  const proc = { once: vi.fn() };
  installShutdown(server, [], { exit, proc: proc as never });
  expect(proc.once.mock.calls.map((c) => c[0])).toEqual(['SIGTERM', 'SIGINT']);
});

test('EADDRINUSE: one clean line and exit code 1', async () => {
  const taken = await listen();
  const port = (taken.address() as AddressInfo).port;
  const exit = vi.fn();
  const log = vi.fn();
  const second = createServer();
  servers.push(second);
  handleListenError(second, port, { exit, log });
  second.listen(port, '127.0.0.1');
  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  expect(log).toHaveBeenCalledExactlyOnceWith(
    `arrtemis: port ${port} is already in use (set PORT to use another)`,
  );
});
