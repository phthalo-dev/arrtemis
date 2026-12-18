import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { hashPasswordCli } from './hash-password.js';
import { handleListenError, installShutdown } from './lifecycle.js';
import { attachSignalrProxy } from './proxy/signalr.js';

async function main(): Promise<void> {
  if (process.argv[2] === 'hash-password') return hashPasswordCli();
  const config = await loadConfig(process.env);
  const app = createApp(config);
  const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }) as Server;
  handleListenError(server, config.port);
  // The only websockets we serve are SignalR; any other upgrade is answered 404 and dropped.
  const signalr = attachSignalrProxy(server, config, { rejectOthers: true });
  installShutdown(server, [signalr.close]);
  server.once('listening', () => {
    console.log(
      `arrtemis listening on ${config.host ?? 'all interfaces'}, port ${config.port} (base path: ${config.basePath || '/'})`,
    );
  });
}

main().catch((err: unknown) => {
  if (err instanceof ConfigError) {
    console.error(err.message);
  } else {
    console.error(err);
  }
  process.exit(1);
});
