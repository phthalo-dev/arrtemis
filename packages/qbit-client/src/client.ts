import type { MaindataDelta, Torrent } from './types.js';

export class QbitHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`qBittorrent request failed with ${status}`);
    this.name = 'QbitHttpError';
  }
}

export interface QbitClientOptions {
  /** arrtemis origin plus optional base path, e.g. `http://host/arrtemis`. */
  baseUrl: string;
  fetch?: typeof fetch;
}

export interface QbitClient {
  version(): Promise<string>;
  maindata(rid: number): Promise<MaindataDelta>;
  torrents(filter?: Record<string, string>): Promise<Torrent[]>;
}

/** Talks to the arrtemis server proxy, which holds the qBittorrent session. */
export function createQbitClient(opts: QbitClientOptions): QbitClient {
  const root = `${opts.baseUrl.replace(/\/$/, '')}/api/qbittorrent/api/v2`;
  const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);

  async function get(path: string, params?: Record<string, string>): Promise<Response> {
    const qs = params ? `?${new URLSearchParams(params).toString()}` : '';
    const res = await doFetch(`${root}/${path}${qs}`, { credentials: 'same-origin' });
    if (!res.ok) throw new QbitHttpError(res.status, await res.text());
    return res;
  }

  return {
    async version() {
      return (await (await get('app/version')).text()).trim().replace(/^v/, '');
    },
    async maindata(rid) {
      return (await get('sync/maindata', { rid: String(rid) })).json() as Promise<MaindataDelta>;
    },
    async torrents(filter) {
      return (await get('torrents/info', filter)).json() as Promise<Torrent[]>;
    },
  };
}
