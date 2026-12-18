import type { Server } from 'node:http';

export const SHUTDOWN_TIMEOUT_MS = 10_000;

type Exit = (code: number) => void;

export interface ShutdownOptions {
  timeoutMs?: number;
  exit?: Exit;
  /** Signals to install handlers for (default SIGTERM and SIGINT). */
  signals?: NodeJS.Signals[];
  proc?: Pick<NodeJS.Process, 'once'>;
}

/**
 * Graceful shutdown on SIGTERM/SIGINT: stop accepting connections, run `closers` (e.g. terminate
 * websockets), let in-flight requests finish, then exit 0. Exits 1 if that takes longer than
 * `timeoutMs`. Returns the shutdown function (idempotent).
 */
export function installShutdown(
  server: Server,
  closers: (() => void)[],
  opts: ShutdownOptions = {},
): (signal: string) => void {
  const exit: Exit = opts.exit ?? ((code) => process.exit(code));
  const timeoutMs = opts.timeoutMs ?? SHUTDOWN_TIMEOUT_MS;
  let started = false;
  const shutdown = (signal: string) => {
    if (started) return;
    started = true;
    console.log(`arrtemis: ${signal} received, shutting down`);
    const timer = setTimeout(() => {
      console.error(`arrtemis: shutdown took longer than ${timeoutMs} ms, exiting`);
      server.closeAllConnections();
      exit(1);
    }, timeoutMs);
    timer.unref();
    server.close(() => {
      clearTimeout(timer);
      exit(0);
    });
    for (const close of closers) close();
    server.closeIdleConnections();
  };
  const proc = opts.proc ?? process;
  for (const signal of opts.signals ?? (['SIGTERM', 'SIGINT'] as const)) {
    proc.once(signal, () => shutdown(signal));
  }
  return shutdown;
}

/** A listen failure is one line on stderr and exit code 1 (no stack trace). */
export function handleListenError(
  server: Server,
  port: number,
  opts: { exit?: Exit; log?: (line: string) => void } = {},
): void {
  const exit: Exit = opts.exit ?? ((code) => process.exit(code));
  const log = opts.log ?? ((line: string) => console.error(line));
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      log(`arrtemis: port ${port} is already in use (set PORT to use another)`);
    } else {
      log(`arrtemis: server error: ${err.message}`);
    }
    exit(1);
  });
}
