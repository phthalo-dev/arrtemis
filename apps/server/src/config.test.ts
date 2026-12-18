import { expect, test } from 'vitest';
import { ConfigError, loadConfig } from './config.js';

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
  const b = await loadConfig({
    AUTH_USERNAME: 'a',
    AUTH_PASSWORD_HASH: '$argon2id$v=19$abc',
    SESSION_SECRET: s,
  });
  expect(b.auth.mode === 'password' && b.auth.passwordHash).toBe('$argon2id$v=19$abc');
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
