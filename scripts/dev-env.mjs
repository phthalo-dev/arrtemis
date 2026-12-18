#!/usr/bin/env node
// Usage: node scripts/dev-env.mjs <envfile>
// Loads <envfile> into the environment, then runs `pnpm dev` with it.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/dev-env.mjs <envfile>');
  process.exit(2);
}
if (!existsSync(file)) {
  console.error(
    `${file} not found. Copy the example first:\n\n  cp ${basename(file)}.example ${file}\n\nthen edit it.`,
  );
  process.exit(1);
}
process.loadEnvFile(file);

const child = spawn('pnpm', ['dev'], { stdio: 'inherit', env: process.env });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => child.kill(sig));
child.on('error', (err) => {
  console.error(`Could not start pnpm: ${err.message}`);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
