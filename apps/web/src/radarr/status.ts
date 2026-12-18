import type { RadarrComponents } from '@arrtemis/arr-client';

export type StatusKey = 'ok' | 'missing' | 'queued' | 'unmonitored' | 'error';

/**
 * Library status for one movie. Precedence: error > queued > ok (has a file) > unmonitored >
 * missing. `hasError` is set by the caller when the movie's queue or import entry has failed.
 */
export function movieStatus(
  movie: RadarrComponents['schemas']['MovieResource'],
  queuedIds: Set<number>,
  hasError = false,
): StatusKey {
  if (hasError) return 'error';
  if (movie.id !== undefined && queuedIds.has(movie.id)) return 'queued';
  if (movie.hasFile) return 'ok';
  if (!movie.monitored) return 'unmonitored';
  return 'missing';
}
