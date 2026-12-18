/** qBittorrent 5.x torrent state names. */
export type TorrentState =
  | 'error'
  | 'missingFiles'
  | 'uploading'
  | 'stoppedUP'
  | 'queuedUP'
  | 'stalledUP'
  | 'checkingUP'
  | 'forcedUP'
  | 'allocating'
  | 'downloading'
  | 'metaDL'
  | 'stoppedDL'
  | 'queuedDL'
  | 'stalledDL'
  | 'checkingDL'
  | 'forcedDL'
  | 'checkingResumeData'
  | 'moving'
  | 'unknown';

export interface Torrent {
  hash: string;
  name: string;
  state: TorrentState;
  progress: number;
  dlspeed: number;
  upspeed: number;
  size: number;
  eta: number;
  category: string;
  /** Comma-separated tag list, as in `torrents/info` and sync deltas. */
  tags: string;
  added_on: number;
  [k: string]: unknown;
}

export interface QbitCategory {
  name: string;
  savePath: string;
}

export interface Maindata {
  rid: number;
  torrents: Record<string, Torrent>;
  categories: Record<string, QbitCategory>;
  tags: string[];
  server_state: Record<string, unknown>;
}

export interface MaindataDelta {
  rid: number;
  full_update?: boolean;
  torrents?: Record<string, Partial<Torrent>>;
  torrents_removed?: string[];
  categories?: Record<string, Partial<QbitCategory>>;
  categories_removed?: string[];
  tags?: string[];
  tags_removed?: string[];
  server_state?: Record<string, unknown>;
}
