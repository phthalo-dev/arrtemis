import type { RadarrComponents } from '@arrtemis/arr-client';

type S = RadarrComponents['schemas'];
export type Movie = S['MovieResource'];

/** Small seeded PRNG (mulberry32) so the library is identical on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJ = [
  'Silent',
  'Crimson',
  'Last',
  'Hollow',
  'Electric',
  'Midnight',
  'Broken',
  'Golden',
  'Distant',
  'Paper',
  'Velvet',
  'Burning',
  'Frozen',
  'Hidden',
  'Savage',
  'Gentle',
  'Lonely',
  'Neon',
  'Rusted',
  'Wandering',
  'Scarlet',
  'Eternal',
  'Quiet',
  'Wild',
  'Iron',
  'Glass',
  'Pale',
  'Lucky',
];
const NOUN = [
  'Harbor',
  'Meridian',
  'Orchard',
  'Signal',
  'Lantern',
  'Cartographer',
  'Station',
  'Garden',
  'Thunder',
  'Horizon',
  'Engine',
  'Archive',
  'Carnival',
  'Tide',
  'Voyage',
  'Citadel',
  'Ember',
  'Compass',
  'Mirage',
  'Kingdom',
  'Pilgrim',
  'Bridge',
  'Frontier',
  'Echo',
  'Palace',
  'Reverie',
];
const TAIL = [
  'of the North',
  'in Bloom',
  'at Dawn',
  'Rising',
  'Reborn',
  'Falls',
  'Unbound',
  'of Glass',
  'Beyond',
  'Returns',
  'and the Sea',
  'Awakens',
];
const GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Romance',
  'Science Fiction',
  'Thriller',
  'War',
  'Western',
];
const STUDIOS = [
  'Northlight Pictures',
  'Blue Heron Films',
  'Ironwood Studios',
  'Paper Moon',
  'Redline Entertainment',
  'Kestrel Productions',
  'Old Mill Pictures',
  'Lantern & Co.',
];
const CERTS = ['G', 'PG', 'PG-13', 'R', 'NR'];
const OPENERS = [
  'A retired surveyor returns to a flooded town to settle an old debt',
  'Two rival couriers are forced to share a single night train',
  'A lighthouse keeper discovers that the signals she sends are being answered',
  'An orchestra on the brink of dissolution takes one last commission',
  'A teenage mechanic inherits a workshop and the secrets buried beneath it',
  'The last cartographer of a shrinking island is asked to draw a map of the sea',
  'A disgraced chef opens a restaurant inside an abandoned station',
  'A family road trip detours through a town that does not appear on any map',
];
const CLOSERS = [
  'Nothing goes to plan.',
  'Everyone has something to hide.',
  'The weather is the least of their problems.',
  'Time is running out.',
  'Some debts are not paid in money.',
];

export const qualityProfiles = [
  profile(1, 'Any', 4),
  profile(2, 'HD - 1080p', 7),
  profile(3, 'Ultra-HD', 31),
];

function profile(id: number, name: string, cutoff: number): S['QualityProfileResource'] {
  const items: [number, string, S['QualitySource'], number][] = [
    [4, 'HDTV-720p', 'tv', 720],
    [5, 'WEBDL-720p', 'webdl', 720],
    [7, 'Bluray-1080p', 'bluray', 1080],
    [3, 'WEBDL-1080p', 'webdl', 1080],
    [31, 'Bluray-2160p', 'bluray', 2160],
  ];
  return {
    id,
    name,
    upgradeAllowed: true,
    cutoff,
    items: items.map(([qid, qname, source, resolution]) => ({
      quality: { id: qid, name: qname, source, resolution, modifier: 'none' },
      items: [],
      allowed: id === 1 || (id === 2 ? resolution <= 1080 : resolution >= 1080),
    })),
    minFormatScore: 0,
    cutoffFormatScore: 0,
    minUpgradeFormatScore: 1,
    formatItems: [],
    language: { id: 1, name: 'English' },
  } satisfies S['QualityProfileResource'];
}

export const tags = [
  { id: 1, label: '4k' },
  { id: 2, label: 'kids' },
  { id: 3, label: 'anime' },
  { id: 4, label: 'favorite' },
  { id: 5, label: 'foreign' },
  { id: 6, label: 'upgrade' },
] satisfies S['TagResource'][];

export const rootFolders = [
  {
    id: 1,
    path: '/media/movies',
    accessible: true,
    freeSpace: 2_410_000_000_000,
    unmappedFolders: [],
  },
  {
    id: 2,
    path: '/media/movies-4k',
    accessible: true,
    freeSpace: 880_000_000_000,
    unmappedFolders: [],
  },
] satisfies S['RootFolderResource'][];

export const defaultMediaManagement = (): S['MediaManagementConfigResource'] =>
  ({
    id: 1,
    autoUnmonitorPreviouslyDownloadedMovies: false,
    recycleBin: '',
    recycleBinCleanupDays: 7,
    downloadPropersAndRepacks: 'preferAndUpgrade',
    createEmptyMovieFolders: false,
    deleteEmptyFolders: false,
    fileDate: 'none',
    rescanAfterRefresh: 'always',
    autoRenameFolders: false,
    pathsDefaultStatic: false,
    setPermissionsLinux: false,
    chmodFolder: '755',
    chownGroup: '',
    skipFreeSpaceCheckWhenImporting: false,
    minimumFreeSpaceWhenImporting: 100,
    copyUsingHardlinks: true,
    useScriptImport: false,
    scriptImportPath: '',
    importExtraFiles: false,
    extraFileExtensions: 'srt',
    enableMediaInfo: true,
  }) satisfies S['MediaManagementConfigResource'];

export const COUNT = 300;
const BASE = Date.parse('2026-12-01T12:00:00Z');
const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString();

const pick = <T>(r: () => number, list: T[]): T => list[Math.floor(r() * list.length)]!;

function makeTitle(r: () => number): string {
  const form = r();
  const a = pick(r, ADJ);
  const n = pick(r, NOUN);
  if (form < 0.45) return `The ${a} ${n}`;
  if (form < 0.7) return `${a} ${n}`;
  if (form < 0.85) return `${n} ${pick(r, TAIL)}`;
  return `The ${n} ${pick(r, TAIL)}`;
}

const sortTitleOf = (t: string): string => t.toLowerCase().replace(/^(the|a|an) /, '');

interface Q {
  id: number;
  name: string;
  source: S['QualitySource'];
  resolution: number;
  gb: [number, number];
}
const QUALITIES: Q[] = [
  { id: 4, name: 'HDTV-720p', source: 'tv', resolution: 720, gb: [1, 3] },
  { id: 5, name: 'WEBDL-720p', source: 'webdl', resolution: 720, gb: [1, 3] },
  { id: 3, name: 'WEBDL-1080p', source: 'webdl', resolution: 1080, gb: [3, 9] },
  { id: 7, name: 'Bluray-1080p', source: 'bluray', resolution: 1080, gb: [6, 16] },
  { id: 31, name: 'Bluray-2160p', source: 'bluray', resolution: 2160, gb: [25, 70] },
];
const GROUPS = ['NTb', 'FLUX', 'CMRG', 'SPARKS', 'EVO', 'TERMINAL', 'GalaxyRG'];

function makeFile(
  r: () => number,
  id: number,
  title: string,
  year: number,
  folder: string,
): S['MovieFileResource'] {
  const q = pick(r, QUALITIES);
  const size = Math.round((q.gb[0] + r() * (q.gb[1] - q.gb[0])) * 1_073_741_824);
  const group = pick(r, GROUPS);
  const dotted = title.replace(/[^\p{L}\p{N}]+/gu, '.').replace(/^\.|\.$/g, '');
  const rel = `${dotted}.${year}.${q.name}-${group}.mkv`;
  return {
    id,
    movieId: id,
    relativePath: rel,
    path: `${folder}/${rel}`,
    size,
    dateAdded: iso(BASE - Math.floor(r() * 900) * DAY),
    sceneName: `${dotted}.${year}.${q.resolution}p.${q.source}.x264-${group}`,
    releaseGroup: group,
    edition: '',
    languages: [{ id: 1, name: 'English' }],
    quality: {
      quality: {
        id: q.id,
        name: q.name,
        source: q.source,
        resolution: q.resolution,
        modifier: 'none',
      },
      revision: { version: 1, real: 0, isRepack: false },
    },
    customFormats: [],
    customFormatScore: 0,
    indexerFlags: 0,
    mediaInfo: {
      id,
      audioBitrate: 0,
      audioChannels: 5.1,
      audioCodec: r() < 0.5 ? 'EAC3' : 'DTS-HD MA',
      audioLanguages: 'eng',
      audioStreamCount: 1 + Math.floor(r() * 2),
      videoBitDepth: q.resolution === 2160 ? 10 : 8,
      videoBitrate: Math.round(size / 7200),
      videoCodec: q.resolution === 2160 ? 'x265' : 'x264',
      videoFps: 23.976,
      videoDynamicRange: q.resolution === 2160 ? 'HDR' : '',
      videoDynamicRangeType: q.resolution === 2160 ? 'HDR10' : '',
      resolution: `${Math.round((q.resolution * 16) / 9)}x${q.resolution}`,
      runTime: '1:52:00',
      scanType: 'Progressive',
      subtitles: 'eng',
    },
    originalFilePath: `${dotted}.${year}/${rel}`,
    qualityCutoffNotMet: false,
  } satisfies S['MovieFileResource'];
}

/** Which ids sit in the download queue (for the "queued" slice of the mix). */
export const queuedIds = new Set<number>();

const LONG_TITLE =
  'The Extraordinarily Long and Unnecessarily Descriptive Chronicle of a Cartographer Who Misplaced an Entire Archipelago During a Particularly Windy Autumn Afternoon';
const SYMBOL_TITLE = 'Æon: Ω & "Quotes"';
const JP_TITLE = '星降る夜の物語';

export function generateLibrary(seed: number): Movie[] {
  const r = rng(seed);
  const movies: Movie[] = [];
  const usedTitles = new Set<string>();

  // Slice assignment: shuffled kinds so the mix is exact but unclustered.
  const kinds: ('downloaded' | 'missing' | 'queued' | 'unmonitored')[] = [];
  const counts = { downloaded: 210, missing: 45, queued: 15, unmonitored: 30 } as const;
  for (const [k, n] of Object.entries(counts) as [keyof typeof counts, number][]) {
    for (let i = 0; i < n; i++) kinds.push(k);
  }
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!];
  }

  for (let i = 0; i < COUNT; i++) {
    const id = i + 1;
    let title = makeTitle(r);
    while (usedTitles.has(title)) title = `${makeTitle(r)} ${['II', 'III', 'Part Two'][i % 3]}`;
    usedTitles.add(title);
    // Degenerate cases pinned to fixed slots.
    if (i === 2) title = LONG_TITLE;
    if (i === 3) title = JP_TITLE;
    if (i === 4) title = SYMBOL_TITLE;

    let kind = kinds[i]!;
    if (i >= 0 && i <= 5) kind = 'downloaded';
    const year = 1950 + Math.floor(Math.pow(r(), 0.45) * 77); // skews recent, 1950..2026
    const hue = (id * 137) % 360;
    const rootFolderPath = r() < 0.2 ? '/media/movies-4k' : '/media/movies';
    const folderName = `${title.replace(/[\\/:*?"<>|]/g, '')} (${year})`;
    const path = `${rootFolderPath}/${folderName}`;
    const releaseMs = Date.UTC(year, Math.floor(r() * 12), 1 + Math.floor(r() * 28));
    const future = kind === 'missing' && year >= 2026 && r() < 0.5;
    const hasFile = kind === 'downloaded';
    const movieFile = hasFile ? makeFile(r, id, title, year, path) : undefined;
    if (kind === 'queued') queuedIds.add(id);

    const nGenres = 1 + Math.floor(r() * 3);
    const genres = [...new Set(Array.from({ length: nGenres }, () => pick(r, GENRES)))];
    const tagIds = [
      ...new Set(Array.from({ length: Math.floor(r() * 3) }, () => 1 + Math.floor(r() * 6))),
    ];
    const overview = i === 1 ? '' : `${pick(r, OPENERS)}. ${pick(r, CLOSERS)}`;
    const rating = (lo: number, hi: number) => Math.round((lo + r() * (hi - lo)) * 10) / 10;
    const posterUrl =
      i === 5
        ? `/MediaCover/${id}/poster-missing.jpg`
        : `/MediaCover/${id}/poster.jpg?lastWrite=${hue}`;
    const images: S['MediaCover'][] =
      i === 0
        ? []
        : [
            { coverType: 'poster', url: posterUrl, remoteUrl: null },
            {
              coverType: 'fanart',
              url: `/MediaCover/${id}/fanart.jpg?lastWrite=${hue}`,
              remoteUrl: null,
            },
          ];

    movies.push({
      id,
      title,
      originalTitle: title,
      originalLanguage: { id: 1, name: 'English' },
      alternateTitles: [],
      sortTitle: sortTitleOf(title),
      sizeOnDisk: movieFile?.size ?? 0,
      status: future ? 'announced' : year >= 2026 && r() < 0.3 ? 'inCinemas' : 'released',
      overview,
      inCinemas: iso(releaseMs),
      physicalRelease: iso(releaseMs + 120 * DAY),
      digitalRelease: iso(releaseMs + 75 * DAY),
      releaseDate: iso(releaseMs + 75 * DAY),
      images,
      website: '',
      year,
      youTubeTrailerId: '',
      studio: pick(r, STUDIOS),
      path,
      qualityProfileId: 1 + Math.floor(r() * 3),
      hasFile,
      movieFileId: hasFile ? id : 0,
      monitored: kind !== 'unmonitored',
      minimumAvailability: 'released',
      isAvailable: !future,
      folderName: path,
      runtime: 75 + Math.floor(r() * 90),
      cleanTitle: title.toLowerCase().replace(/[^a-z0-9]/g, ''),
      imdbId: `tt${String(1_000_000 + id * 7919).padStart(7, '0')}`,
      tmdbId: 10_000 + id * 13,
      titleSlug: String(10_000 + id * 13),
      rootFolderPath,
      folder: folderName,
      certification: pick(r, CERTS),
      genres,
      tags: tagIds,
      added: iso(BASE - Math.floor(r() * 1200) * DAY),
      ratings: {
        imdb: { votes: Math.floor(r() * 400_000), value: rating(4, 9), type: 'user' },
        tmdb: { votes: Math.floor(r() * 9000), value: rating(4, 9), type: 'user' },
        rottenTomatoes: { votes: 0, value: Math.floor(30 + r() * 70), type: 'user' },
      },
      movieFile,
      popularity: Math.round(r() * 5000) / 10,
      statistics: {
        movieFileCount: hasFile ? 1 : 0,
        sizeOnDisk: movieFile?.size ?? 0,
        releaseGroups: movieFile?.releaseGroup ? [movieFile.releaseGroup] : [],
        movieFileQualities: movieFile?.quality?.quality ? [movieFile.quality.quality] : [],
      },
    } satisfies Movie);
  }
  return movies;
}

/** Grab -> import history for a movie, newest first. Deterministic per movie. */
export function historyFor(movie: Movie): S['HistoryResource'][] {
  const id = movie.id ?? 0;
  const r = rng(id * 7919);
  const out: S['HistoryResource'][] = [];
  const q = movie.movieFile?.quality ?? {
    quality: { id: 3, name: 'WEBDL-1080p', source: 'webdl', resolution: 1080, modifier: 'none' },
    revision: { version: 1, real: 0, isRepack: false },
  };
  const base = Date.parse(movie.movieFile?.dateAdded ?? iso(BASE - 30 * DAY));
  const source = movie.movieFile?.sceneName ?? `${movie.title}.${movie.year}.1080p.WEB-DL-NTb`;
  const hist = (
    n: number,
    eventType: S['MovieHistoryEventType'],
    date: number,
    data: Record<string, string>,
  ): S['HistoryResource'] => ({
    id: id * 10 + n,
    movieId: id,
    sourceTitle: source,
    languages: [{ id: 1, name: 'English' }],
    quality: q,
    customFormats: [],
    customFormatScore: 0,
    qualityCutoffNotMet: false,
    date: iso(date),
    downloadId: `DL${id}${n}`.padEnd(40, 'A'),
    eventType,
    data,
  });
  if (movie.hasFile) {
    out.push(
      hist(3, 'downloadFolderImported', base, {
        droppedPath: `/downloads/${source}.mkv`,
        importedPath: movie.movieFile?.path ?? '',
      }),
    );
    out.push(
      hist(2, 'grabbed', base - 3_600_000, {
        indexer: 'MockIndexer',
        releaseGroup: movie.movieFile?.releaseGroup ?? '',
      }),
    );
    if (r() < 0.25)
      out.push(hist(1, 'downloadFailed', base - 2 * DAY, { message: 'Stalled, no connections' }));
  } else if (movie.monitored && r() < 0.4) {
    out.push(hist(1, 'downloadFailed', base - DAY, { message: 'Download client unavailable' }));
  }
  return out.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}
