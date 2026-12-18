import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { ConfigError, loadConfig } from './config.js';
import { hashPassword } from './hash-password.js';

test('service omitted when its URL is unset', async () => {
  const c = await loadConfig({ AUTH: 'none' });
  expect(c.services).toEqual({});
});
test('URL without API key is a ConfigError naming the variable', async () => {
  await expect(loadConfig({ AUTH: 'none', RADARR_URL: 'http://r:7878' })).rejects.toThrow(
    /RADARR_API_KEY/,
  );
});
test('trailing slash stripped, upstream path prefix kept', async () => {
  const c = await loadConfig({
    AUTH: 'none',
    RADARR_URL: 'http://r:7878/radarr/',
    RADARR_API_KEY: 'k',
  });
  expect(c.services.radarr?.url).toBe('http://r:7878/radarr');
});
test('BASE_PATH normalised', async () => {
  expect((await loadConfig({ AUTH: 'none', BASE_PATH: 'arrtemis/' })).basePath).toBe('/arrtemis');
  expect((await loadConfig({ AUTH: 'none', BASE_PATH: '/' })).basePath).toBe('');
});
test('password mode requires username, password and a >=32-char secret', async () => {
  await expect(loadConfig({ AUTH_USERNAME: 'a', AUTH_PASSWORD: 'p' })).rejects.toThrow(
    /SESSION_SECRET/,
  );
  await expect(
    loadConfig({ AUTH_USERNAME: 'a', AUTH_PASSWORD: 'p', SESSION_SECRET: 'short' }),
  ).rejects.toThrow(/SESSION_SECRET/);
});
test('plain AUTH_PASSWORD is hashed with argon2; AUTH_PASSWORD_HASH used verbatim', async () => {
  const s = 'x'.repeat(32);
  const a = await loadConfig({ AUTH_USERNAME: 'a', AUTH_PASSWORD: 'p', SESSION_SECRET: s });
  expect(a.auth.mode === 'password' && a.auth.passwordHash.startsWith('$argon2id$')).toBe(true);
  const preset = await hashPassword('p');
  const b = await loadConfig({ AUTH_USERNAME: 'a', AUTH_PASSWORD_HASH: preset, SESSION_SECRET: s });
  expect(b.auth.mode === 'password' && b.auth.passwordHash).toBe(preset);
});
test('invalid URL is a ConfigError', async () => {
  await expect(
    loadConfig({ AUTH: 'none', SONARR_URL: 'not a url', SONARR_API_KEY: 'k' }),
  ).rejects.toThrow(ConfigError);
});
test('non-http URL rejected', async () => {
  await expect(
    loadConfig({ AUTH: 'none', SONARR_URL: 'ftp://s', SONARR_API_KEY: 'k' }),
  ).rejects.toThrow(/SONARR_URL/);
});
test('HOST: unset listens on every interface; set binds to that address', async () => {
  expect((await loadConfig({ AUTH: 'none' })).host).toBeUndefined();
  expect((await loadConfig({ AUTH: 'none', HOST: '127.0.0.1' })).host).toBe('127.0.0.1');
  expect((await loadConfig({ AUTH: 'none', HOST: '  ' })).host).toBeUndefined();
});

test('PORT default, valid and invalid', async () => {
  expect((await loadConfig({ AUTH: 'none' })).port).toBe(3000);
  expect((await loadConfig({ AUTH: 'none', PORT: '8080' })).port).toBe(8080);
  for (const p of ['0', '65536', 'abc', '1.5'])
    await expect(loadConfig({ AUTH: 'none', PORT: p })).rejects.toThrow(/PORT/);
});
test('AUTH invalid value rejected; qbittorrent needs credentials', async () => {
  await expect(loadConfig({ AUTH: 'bogus' })).rejects.toThrow(/AUTH/);
  await expect(loadConfig({ AUTH: 'none', QBITTORRENT_URL: 'http://q' })).rejects.toThrow(
    /QBITTORRENT_USERNAME/,
  );
  const c = await loadConfig({
    AUTH: 'none',
    QBITTORRENT_URL: 'http://q:8080',
    QBITTORRENT_USERNAME: 'u',
    QBITTORRENT_PASSWORD: 'p',
  });
  expect(c.services.qbittorrent).toEqual({
    name: 'qbittorrent',
    url: 'http://q:8080',
    username: 'u',
    password: 'p',
  });
});

test('TRUST_PROXY defaults to false, accepts true/false, rejects anything else', async () => {
  expect((await loadConfig({ AUTH: 'none' })).trustProxy).toBe(false);
  expect((await loadConfig({ AUTH: 'none', TRUST_PROXY: '' })).trustProxy).toBe(false);
  expect((await loadConfig({ AUTH: 'none', TRUST_PROXY: 'true' })).trustProxy).toBe(true);
  expect((await loadConfig({ AUTH: 'none', TRUST_PROXY: 'false' })).trustProxy).toBe(false);
  for (const v of ['1', 'yes', 'on', 'maybe'])
    await expect(loadConfig({ AUTH: 'none', TRUST_PROXY: v })).rejects.toThrow(/TRUST_PROXY/);
});

test.each([
  'changeme',
  '$argon2id$v=19$abc',
  '$$argon2id$$v=19$$m=19456,t=2,p=1$$c2FsdHNhbHQ$$aGFzaA',
  'argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2g',
  '$2b$10$abcdefghijklmnopqrstuv',
])('AUTH_PASSWORD_HASH that is not an argon2 PHC string (%s) fails fast', async (bad) => {
  const err = await loadConfig({
    AUTH_USERNAME: 'a',
    AUTH_PASSWORD_HASH: bad,
    SESSION_SECRET: 'x'.repeat(32),
  }).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ConfigError);
  expect((err as Error).message).toMatch(/AUTH_PASSWORD_HASH/);
  expect((err as Error).message).toMatch(/hash-password/);
  expect((err as Error).message).not.toContain(bad);
});

test('the compose example placeholder hash fails fast', async () => {
  const compose = readFileSync(
    new URL('../../../docker-compose.example.yml', import.meta.url),
    'utf8',
  );
  const placeholder = /AUTH_PASSWORD_HASH:\s*(\S+)/.exec(compose)?.[1];
  expect(placeholder).toBeDefined();
  await expect(
    loadConfig({
      AUTH_USERNAME: 'admin',
      AUTH_PASSWORD_HASH: placeholder,
      SESSION_SECRET: 'x'.repeat(32),
    }),
  ).rejects.toThrow(/AUTH_PASSWORD_HASH/);
});
