import { fileURLToPath } from 'node:url';
import { hashPassword } from './hash-password.js';

export type ServiceName = 'radarr' | 'sonarr' | 'prowlarr' | 'qbittorrent';
export interface ArrService {
  name: 'radarr' | 'sonarr' | 'prowlarr';
  url: string;
  apiKey: string;
}
export interface QbitService {
  name: 'qbittorrent';
  url: string;
  username: string;
  password: string;
}
export type ServiceConfig = ArrService | QbitService;
export interface Config {
  port: number;
  /** Address to listen on (`HOST`). Unset: every interface, as a container needs. */
  host?: string;
  basePath: string;
  /** Directory holding the built SPA (`WEB_DIST`). Unset: no static serving. */
  webDist?: string;
  /** Trust the reverse proxy's X-Forwarded-For (rightmost entry) for client IPs. */
  trustProxy: boolean;
  auth:
    | { mode: 'none' }
    | { mode: 'password'; username: string; passwordHash: string; sessionSecret: string };
  services: Partial<Record<ServiceName, ServiceConfig>>;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

type Env = Record<string, string | undefined>;

const nonEmpty = (v: string | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

function required(env: Env, key: string, hint = ''): string {
  const v = nonEmpty(env[key]);
  if (!v) throw new ConfigError(`${key} is required${hint}`);
  return v;
}

function parseUrl(key: string, raw: string): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new ConfigError(`${key} is not a valid URL: ${raw}`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new ConfigError(`${key} must be an http(s) URL: ${raw}`);
  }
  return raw.replace(/\/+$/, '');
}

function parsePort(raw: string | undefined): number {
  const v = nonEmpty(raw);
  if (v === undefined) return 3000;
  const n = Number(v);
  if (!/^\d+$/.test(v) || n < 1 || n > 65535) {
    throw new ConfigError(`PORT must be an integer between 1 and 65535, got: ${v}`);
  }
  return n;
}

function parseBasePath(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}

function parseTrustProxy(raw: string | undefined): boolean {
  const v = nonEmpty(raw)?.toLowerCase();
  if (v === undefined || v === 'false') return false;
  if (v === 'true') return true;
  throw new ConfigError(`TRUST_PROXY must be 'true' or 'false', got: ${raw?.trim()}`);
}

function parseServices(env: Env): Config['services'] {
  const services: Config['services'] = {};
  for (const name of ['radarr', 'sonarr', 'prowlarr'] as const) {
    const P = name.toUpperCase();
    const url = nonEmpty(env[`${P}_URL`]);
    if (!url) continue;
    services[name] = {
      name,
      url: parseUrl(`${P}_URL`, url),
      apiKey: required(env, `${P}_API_KEY`, ` when ${P}_URL is set`),
    };
  }
  const qurl = nonEmpty(env.QBITTORRENT_URL);
  if (qurl) {
    services.qbittorrent = {
      name: 'qbittorrent',
      url: parseUrl('QBITTORRENT_URL', qurl),
      username: required(env, 'QBITTORRENT_USERNAME', ' when QBITTORRENT_URL is set'),
      password: required(env, 'QBITTORRENT_PASSWORD', ' when QBITTORRENT_URL is set'),
    };
  }
  return services;
}

/** `$argon2id$v=19$m=…,t=…,p=…$<salt>$<hash>` (argon2i/argon2d accepted too). */
const ARGON2_PHC =
  /^\$argon2(id|i|d)\$v=\d+\$m=\d+,t=\d+,p=\d+(,[a-z]+=[^$,]+)*\$[A-Za-z0-9+/]+={0,2}\$[A-Za-z0-9+/]+={0,2}$/;

async function parseAuth(env: Env): Promise<Config['auth']> {
  const mode = nonEmpty(env.AUTH) ?? 'password';
  if (mode === 'none') return { mode: 'none' };
  if (mode !== 'password') {
    throw new ConfigError(`AUTH must be 'password' or 'none', got: ${mode}`);
  }
  const username = required(env, 'AUTH_USERNAME', " when AUTH is 'password'");
  const sessionSecret = required(env, 'SESSION_SECRET', " when AUTH is 'password'");
  if (sessionSecret.length < 32) {
    throw new ConfigError('SESSION_SECRET must be at least 32 characters');
  }
  const presetHash = nonEmpty(env.AUTH_PASSWORD_HASH);
  if (presetHash) {
    if (!ARGON2_PHC.test(presetHash)) {
      throw new ConfigError(
        'AUTH_PASSWORD_HASH is not a valid argon2 hash (expected a PHC string starting with ' +
          "'$argon2'). Generate one with the hash-password command, e.g. " +
          '`docker run --rm -it ghcr.io/phthalo-dev/arrtemis hash-password`. In a compose file, ' +
          "write every '$' as '$$'.",
      );
    }
    return { mode: 'password', username, passwordHash: presetHash, sessionSecret };
  }
  const password = nonEmpty(env.AUTH_PASSWORD);
  if (!password) {
    throw new ConfigError('AUTH_PASSWORD or AUTH_PASSWORD_HASH is required');
  }
  return { mode: 'password', username, passwordHash: await hashPassword(password), sessionSecret };
}

export async function loadConfig(env: Env): Promise<Config> {
  return {
    port: parsePort(env.PORT),
    host: nonEmpty(env.HOST),
    basePath: parseBasePath(env.BASE_PATH),
    webDist: nonEmpty(env.WEB_DIST) ?? fileURLToPath(new URL('../../web/dist', import.meta.url)),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    auth: await parseAuth(env),
    services: parseServices(env),
  };
}
