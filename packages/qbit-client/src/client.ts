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
  /** Stops (pauses) torrents. 5.x `torrents/stop`, falling back to 4.x `torrents/pause` on 404. */
  stop(hashes: string[]): Promise<void>;
  /** Starts (resumes) torrents. 5.x `torrents/start`, falling back to 4.x `torrents/resume` on 404. */
  start(hashes: string[]): Promise<void>;
  /** Removes torrents; `deleteFiles` also deletes their downloaded data from disk. */
  delete(hashes: string[], deleteFiles: boolean): Promise<void>;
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

  async function post(path: string, form: Record<string, string>): Promise<Response> {
    const res = await doFetch(`${root}/${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
    });
    if (!res.ok) throw new QbitHttpError(res.status, await res.text());
    return res;
  }

  /** qBittorrent 5.0 renamed pause/resume to stop/start; 4.x answers the new names with 404. */
  async function postRenamed(path: string, legacy: string, form: Record<string, string>) {
    try {
      await post(path, form);
    } catch (e) {
      if (!(e instanceof QbitHttpError) || e.status !== 404) throw e;
      await post(legacy, form);
    }
  }

  const hashList = (hashes: string[]) => hashes.join('|');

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
    async stop(hashes) {
      await postRenamed('torrents/stop', 'torrents/pause', { hashes: hashList(hashes) });
    },
    async start(hashes) {
      await postRenamed('torrents/start', 'torrents/resume', { hashes: hashList(hashes) });
    },
    async delete(hashes, deleteFiles) {
      await post('torrents/delete', { hashes: hashList(hashes), deleteFiles: String(deleteFiles) });
    },
  };
}
