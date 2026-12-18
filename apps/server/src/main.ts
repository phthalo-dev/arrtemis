import { serve } from '@hono/node-server';
import type { Server } from 'node:http';
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { runHashPassword } from './hash-password.js';
import { attachSignalrProxy } from './proxy/signalr.js';

async function main(): Promise<void> {
  if (process.argv[2] === 'hash-password') return runHashPassword();
  const config = await loadConfig(process.env);
  const app = createApp(config);
  const server = serve({ fetch: app.fetch, port: config.port }) as Server;
  attachSignalrProxy(server, config);
  console.log(`arrtemis listening on port ${config.port} (base path: ${config.basePath || '/'})`);
}

main().catch((err: unknown) => {
  if (err instanceof ConfigError) {
    console.error(err.message);
  } else {
    console.error(err);
  }
  process.exit(1);
});
