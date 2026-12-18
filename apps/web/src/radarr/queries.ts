import type { RadarrComponents } from '@arrtemis/arr-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { arrClient } from '../api/clients.js';
import { basePath } from '../api/basePath.js';
import { useServices } from '../api/services.js';
import { queryKey } from '../live/queryKeys.js';
import {
  SettingsValidationError,
  useSettingsForm,
  type SettingsValidationIssue,
} from '../settings/useSettingsForm.js';

type S = RadarrComponents['schemas'];
export type Movie = S['MovieResource'];

/** True once the services query reports Radarr as `ok`; hooks never call a gated service. */
function useRadarrEnabled(): boolean {
  const { data } = useServices();
  return data?.find((s) => s.name === 'radarr')?.state === 'ok';
}

/** A failed Radarr request; `status` is the HTTP status. */
export class RadarrError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Radarr request failed: ${status}`);
    this.status = status;
  }
}

export const isNotFound = (e: unknown): boolean => e instanceof RadarrError && e.status === 404;

function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || r.data === undefined) throw new RadarrError(r.response.status);
  return r.data;
}

/** The proxied (same-origin) URL of a movie's poster or fanart; never the external `remoteUrl`. */
export function radarrImageUrl(movie: Movie, type: 'poster' | 'fanart'): string | undefined {
  const url = movie.images?.find((i) => i.coverType === type)?.url;
  // Radarr writes its own URL base into the path (`/radarr/MediaCover/…`); the proxy wants only
  // the part from `/MediaCover/` on.
  const i = url?.indexOf('/MediaCover/') ?? -1;
  if (!url || i < 0) return undefined;
  return `${basePath()}/api/radarr${url.slice(i)}`;
}

export function useMovies() {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'movie'),
    enabled,
    queryFn: async () => unwrap(await arrClient('radarr').GET('/api/v3/movie', {})),
  });
}

export function useMovie(id: number) {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'movie', id),
    enabled,
    // An unknown id is an answer, not a hiccup: show "not found" without retrying.
    retry: (count, error) => !isNotFound(error) && count < 1,
    queryFn: async () =>
      unwrap(await arrClient('radarr').GET('/api/v3/movie/{id}', { params: { path: { id } } })),
  });
}

export function useMovieFiles(id: number) {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'moviefile', id),
    enabled,
    queryFn: async () =>
      unwrap(
        await arrClient('radarr').GET('/api/v3/moviefile', {
          params: { query: { movieId: [id] } },
        }),
      ),
  });
}

export function useMovieHistory(id: number) {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'history', 'movie', id),
    enabled,
    queryFn: async () =>
      unwrap(
        await arrClient('radarr').GET('/api/v3/history/movie', {
          params: { query: { movieId: id } },
        }),
      ),
  });
}

export function useQualityProfiles() {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'qualityprofile'),
    enabled,
    queryFn: async () => unwrap(await arrClient('radarr').GET('/api/v3/qualityprofile', {})),
  });
}

export function useTags() {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'tag'),
    enabled,
    queryFn: async () => unwrap(await arrClient('radarr').GET('/api/v3/tag', {})),
  });
}

export function useRootFolders() {
  const enabled = useRadarrEnabled();
  return useQuery({
    queryKey: queryKey('radarr', 'rootfolder'),
    enabled,
    queryFn: async () => unwrap(await arrClient('radarr').GET('/api/v3/rootfolder', {})),
  });
}

/**
 * PUT the full movie (never a partial). The detail and list caches update immediately, roll
 * back if the request fails, and are refetched once it settles.
 */
export function useUpdateMovie() {
  const qc = useQueryClient();
  const listKey = queryKey('radarr', 'movie');
  return useMutation({
    mutationFn: async (movie: Movie & { id: number }) =>
      unwrap(
        await arrClient('radarr').PUT('/api/v3/movie/{id}', {
          params: { path: { id: String(movie.id) } },
          body: movie,
        }),
      ),
    onMutate: async (movie) => {
      const detailKey = queryKey('radarr', 'movie', movie.id);
      await Promise.all([
        qc.cancelQueries({ queryKey: detailKey }),
        qc.cancelQueries({ queryKey: listKey, exact: true }),
      ]);
      const prevDetail = qc.getQueryData<Movie>(detailKey);
      const hadDetail = prevDetail !== undefined;
      const prevList = qc.getQueryData<Movie[]>(listKey);
      if (hadDetail) qc.setQueryData<Movie>(detailKey, movie);
      qc.setQueryData<Movie[]>(listKey, (old) => old?.map((m) => (m.id === movie.id ? movie : m)));
      return { detailKey, prevDetail, prevList, hadDetail };
    },
    onError: (_e, _movie, ctx) => {
      if (!ctx) return;
      if (ctx.hadDetail) qc.setQueryData(ctx.detailKey, ctx.prevDetail);
      qc.setQueryData(listKey, ctx.prevList);
    },
    onSettled: (_d, _e, movie) => {
      void qc.invalidateQueries({ queryKey: queryKey('radarr', 'movie', movie.id) });
      void qc.invalidateQueries({ queryKey: listKey, exact: true });
    },
  });
}

/** Asks Radarr to search its indexers for one movie (`MoviesSearch`). Resolves once queued. */
export function useMovieSearch() {
  return useMutation({
    mutationFn: async (movieId: number) =>
      unwrap(
        await arrClient('radarr').POST('/api/v3/command', {
          // The generated schema types the base command only; MoviesSearch adds `movieIds`.
          body: { name: 'MoviesSearch', movieIds: [movieId] } as S['CommandResource'],
        }),
      ),
  });
}

/** The paths `MediaManagementForm` renders; `extraFileExtensions` only while extras are imported. */
const mediaManagementFields = (v: MediaManagementConfig): string[] => [
  'createEmptyMovieFolders',
  'deleteEmptyFolders',
  'skipFreeSpaceCheckWhenImporting',
  'minimumFreeSpaceWhenImporting',
  'copyUsingHardlinks',
  'importExtraFiles',
  ...(v.importExtraFiles ? ['extraFileExtensions'] : []),
  'autoUnmonitorPreviouslyDownloadedMovies',
  'downloadPropersAndRepacks',
  'enableMediaInfo',
  'rescanAfterRefresh',
  'fileDate',
  'recycleBin',
  'recycleBinCleanupDays',
  'setPermissionsLinux',
  'chmodFolder',
  'chownGroup',
];

export type MediaManagementConfig = S['MediaManagementConfigResource'];

/**
 * Radarr's media management settings as an editable form (see `useSettingsForm`). The save
 * sends the full resource; a 400 carries `[{propertyName, errorMessage}]`, surfaced per field.
 */
export function useMediaManagementForm() {
  const enabled = useRadarrEnabled();
  return useSettingsForm<MediaManagementConfig>(
    queryKey('radarr', 'config', 'mediamanagement'),
    async () => unwrap(await arrClient('radarr').GET('/api/v3/config/mediamanagement', {})),
    async (body) => {
      const r = await arrClient('radarr').PUT('/api/v3/config/mediamanagement/{id}', {
        params: { path: { id: String(body.id ?? 1) } },
        body,
      });
      if (r.response.status === 400) {
        const issues: unknown = r.error;
        throw new SettingsValidationError(
          Array.isArray(issues)
            ? issues.filter(
                (e): e is SettingsValidationIssue =>
                  typeof e?.propertyName === 'string' && typeof e?.errorMessage === 'string',
              )
            : [],
        );
      }
      return unwrap(r);
    },
    { enabled, fields: mediaManagementFields, rejectedMessage: 'Radarr rejected the change.' },
  );
}
