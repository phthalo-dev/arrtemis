#!/usr/bin/env node
// Usage: node scripts/screenshots.mjs [outDir]   (default: ./screenshots)
//
// Starts `pnpm dev:mock` on a free port, signs in, and captures the design-review screens in dark
// and light at 1440×900, the movie list at 390 px wide, and the radarr-down and qbit-bad-login
// service gates. The dev server is stopped on exit, error included. Needs a Playwright Chromium
// (`pnpm exec playwright install chromium`); if the exact build Playwright wants is missing, the
// newest cached headless shell is used.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout } from 'node:timers';
import { chromium } from 'playwright';

const outDir = resolve(process.argv[2] ?? 'screenshots');
mkdirSync(outDir, { recursive: true });

/* ---- dev server ---- */

const freePort = () =>
  new Promise((ok, fail) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', fail);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => ok(port));
    });
  });

let server;
const stopServer = () => {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  // Detached, so the whole group (pnpm → pnpm → vite) goes.
  try {
    process.kill(-server.pid, 'SIGTERM');
  } catch {
    // Already gone.
  }
};
process.on('exit', stopServer);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    stopServer();
    process.exit(130);
  });
}

/** Resolves with the base URL once Vite is listening; rejects if it exits first. */
function startServer(port, bypassLock) {
  const args = ['dev:mock', '--port', String(port), '--strictPort'];
  if (bypassLock) args.push('--bypass-lock');
  server = spawn('pnpm', args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  return new Promise((ok, fail) => {
    const onData = (chunk) => {
      log += chunk;
      if (log.includes(`localhost:${port}`)) ok(`http://localhost:${port}`);
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', onData);
    server.on('exit', (code) =>
      fail(Object.assign(new Error(`dev server exited (${code})`), { log })),
    );
    setTimeout(
      () => fail(Object.assign(new Error('dev server did not start in 60s'), { log })),
      60_000,
    ).unref();
  });
}

async function start() {
  const port = await freePort();
  try {
    return await startServer(port, false);
  } catch (err) {
    // Another Vite dev server (e.g. the usual one on 5173) holds the project's command lock.
    if (!String(err.log).includes('--bypass-lock')) throw err;
    stopServer();
    return startServer(port, true);
  }
}

/* ---- browser ---- */

const DEFAULT_CACHE =
  {
    darwin: 'Library/Caches/ms-playwright',
    win32: 'AppData/Local/ms-playwright',
  }[process.platform] ?? '.cache/ms-playwright';

/** Playwright's own Chromium if installed (undefined), else the newest cached headless shell. */
function executablePath() {
  if (existsSync(chromium.executablePath())) return undefined;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), DEFAULT_CACHE);
  if (!existsSync(cache)) return undefined;
  const builds = readdirSync(cache)
    .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const dir of builds) {
    const root = join(cache, dir);
    const sub = readdirSync(root).find((d) => d.startsWith('chrome-headless-shell'));
    const exe = sub && join(root, sub, 'chrome-headless-shell');
    if (exe && existsSync(exe)) return exe;
  }
  return undefined;
}

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

async function signedInPage(browser, base, theme, viewport, scenario = 'default') {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(
    // Runs in the page, before the app loads.
    ([t, s]) => {
      /* global localStorage */
      localStorage.setItem('arrtemis:theme', t);
      localStorage.setItem('arrtemis:mock-scenario', s);
    },
    [theme, scenario],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`  pageerror: ${e.message}`));
  await page.goto(`${base}/login`);
  await page.getByLabel('Username').fill('review');
  await page.getByLabel('Password').fill('review');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 });
  return page;
}

const settle = (page, ms = 700) => page.waitForTimeout(ms);
const rows = (page, label) =>
  page.waitForSelector(`table[aria-label="${label}"] tbody tr`, { timeout: 15_000 });

/** [name, path, prepare?] — each starts from a fresh navigation. */
const SCREENS = [
  ['movies-list', '/radarr/movies', (p) => rows(p, 'Movies')],
  ['movies-grid', '/radarr/movies?view=grid', (p) => p.waitForSelector('[role="listitem"]')],
  ['movies-filtered', '/radarr/movies?f=status:missing', (p) => rows(p, 'Movies')],
  ['detail-normal', '/radarr/movies/7', (p) => p.waitForSelector('h1')],
  ['detail-no-images', '/radarr/movies/1', (p) => p.waitForSelector('h1')],
  [
    'detail-edit-drawer',
    '/radarr/movies/7',
    async (p) => {
      await p.waitForSelector('h1');
      await settle(p, 300);
      await p.keyboard.press('e');
      await p.waitForSelector('dialog[open]');
    },
  ],
  [
    'settings-clean',
    '/radarr/settings/media-management',
    (p) => p.getByText('Create empty movie folders').waitFor(),
  ],
  [
    'settings-dirty',
    '/radarr/settings/media-management',
    async (p) => {
      await p.getByText('Create empty movie folders').waitFor();
      await p.getByRole('switch', { name: 'Delete empty folders' }).click({ force: true });
    },
  ],
  ['torrents-list', '/qbittorrent/torrents', (p) => rows(p, 'Torrents')],
  [
    'torrents-drawer',
    '/qbittorrent/torrents',
    async (p) => {
      await rows(p, 'Torrents');
      await settle(p, 300);
      await p.keyboard.press('j');
      await p.keyboard.press('Enter');
      await p.waitForSelector('dialog[open]');
    },
  ],
];

/** [scenario, path, gate heading] — mock scenarios whose service gate replaces the screen. */
const GATES = [
  ['radarr-down', '/radarr/movies', 'Radarr is unreachable'],
  ['qbit-bad-login', '/qbittorrent/torrents', 'Login rejected'],
];

async function capture(page, base, name, path, prepare, theme) {
  await page.goto(base + path);
  await prepare?.(page);
  await settle(page);
  const file = join(outDir, `${name}-${theme}.png`);
  await page.screenshot({ path: file });
  console.log(`  ${file}`);
}

async function main() {
  console.log('Starting the mock dev server…');
  const base = await start();
  console.log(`  ${base}`);
  const browser = await chromium.launch({ executablePath: executablePath() });
  try {
    for (const theme of ['dark', 'light']) {
      console.log(`${theme}:`);
      const page = await signedInPage(browser, base, theme, DESKTOP);
      for (const [name, path, prepare] of SCREENS)
        await capture(page, base, name, path, prepare, theme);
      await page.context().close();

      const phone = await signedInPage(browser, base, theme, PHONE);
      await capture(
        phone,
        base,
        'movies-list-390',
        '/radarr/movies',
        (p) => rows(p, 'Movies'),
        theme,
      );
      await phone.context().close();

      for (const [scenario, path, title] of GATES) {
        const gate = await signedInPage(browser, base, theme, DESKTOP, scenario);
        const prepare = (p) => p.getByRole('heading', { level: 1, name: title }).waitFor();
        await capture(gate, base, `gate-${scenario}`, path, prepare, theme);
        await gate.context().close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().then(
  () => {
    stopServer();
    process.exit(0);
  },
  (err) => {
    console.error(err.message);
    if (err.log) console.error(err.log);
    stopServer();
    process.exit(1);
  },
);
