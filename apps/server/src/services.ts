import { Hono } from 'hono';
import type { AppEnv } from './app.js';
import type { ArrService, ServiceConfig, ServiceName } from './config.js';
import { QbitAuthError, type QbitSession } from './proxy/qbit.js';
import { MIN_VERSIONS, isSupported, type ServiceStatus } from './types.js';
import { parseVersion } from './version.js';

export const PROBE_TIMEOUT_MS = 5_000;
const ORDER: ServiceName[] = ['radarr', 'sonarr', 'prowlarr', 'qbittorrent'];

export interface ServicesOptions {
  getQbitSession: () => QbitSession | undefined;
  probeTimeoutMs?: number;
}

type Probe = Pick<ServiceStatus, 'state' | 'version'>;

function classify(name: ServiceName, raw: string): Probe {
  const version = raw.trim().replace(/^v/i, '');
  if (!parseVersion(version)) return { state: 'unreachable' };
  return { state: isSupported(name, version) ? 'ok' : 'unsupported', version };
}

async function probeArr(
  svc: ArrService,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<Probe> {
  const api = svc.name === 'prowlarr' ? 'v1' : 'v3';
  const res = await fetchImpl(`${svc.url}/api/${api}/system/status`, {
    headers: { 'x-api-key': svc.apiKey, accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel();
    return { state: 'unauthorized' };
  }
  if (!res.ok) {
    await res.body?.cancel();
    return { state: 'unreachable' };
  }
  const body = (await res.json()) as { version?: unknown };
  return typeof body.version === 'string'
    ? classify(svc.name, body.version)
    : { state: 'unreachable' };
}

async function probeQbit(session: QbitSession, timeoutMs: number): Promise<Probe> {
  const res = await session.request('api/v2/app/version', {
    method: 'GET',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401 || res.status === 403) {
    await res.body?.cancel();
    return { state: 'unauthorized' };
  }
  if (!res.ok) {
    await res.body?.cancel();
    return { state: 'unreachable' };
  }
  return classify('qbittorrent', await res.text());
}

/** Never rejects; login may not honour the abort signal, so also race a timer. */
async function safely(run: () => Promise<Probe>, timeoutMs: number): Promise<Probe> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<Probe>((resolve) => {
    timer = setTimeout(() => resolve({ state: 'unreachable' }), timeoutMs);
  });
  try {
    return await Promise.race([run(), deadline]);
  } catch (e) {
    return { state: e instanceof QbitAuthError ? 'unauthorized' : 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export function servicesRoutes(opts: ServicesOptions): Hono<AppEnv> {
  const timeoutMs = opts.probeTimeoutMs ?? PROBE_TIMEOUT_MS;
  const app = new Hono<AppEnv>();

  app.get('/services', async (c) => {
    const configured = c.get('config').services;
    const upstreamFetch = c.get('upstreamFetch');
    const statuses = await Promise.all(
      ORDER.flatMap((name) => {
        const svc: ServiceConfig | undefined = configured[name];
        if (!svc) return [];
        const run = async (): Promise<Probe> => {
          if (svc.name === 'qbittorrent') {
            const session = opts.getQbitSession();
            return session ? probeQbit(session, timeoutMs) : { state: 'unreachable' };
          }
          return probeArr(svc, upstreamFetch, timeoutMs);
        };
        return [
          safely(run, timeoutMs).then((p): ServiceStatus => ({
            name,
            ...p,
            minVersion: MIN_VERSIONS[name],
          })),
        ];
      }),
    );
    return c.json(statuses);
  });

  return app;
}
