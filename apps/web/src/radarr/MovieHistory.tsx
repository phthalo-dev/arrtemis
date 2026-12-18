import type { RadarrComponents } from '@arrtemis/arr-client';
import { Button, EmptyState } from '@var-ui/react';
import { formatRelativeDate } from '../ui/format.js';
import { StatusDot } from '../ui/StatusDot.js';
import * as d from './detailStyles.js';
import { RowsSkeleton } from './MovieFiles.js';
import { useMovieHistory } from './queries.js';
import type { StatusKey } from './status.js';

type EventType = RadarrComponents['schemas']['MovieHistoryEventType'];

/** Label and dot colour per history event; the dot reuses the library status palette. */
const EVENT: Record<EventType, { label: string; status: StatusKey }> = {
  grabbed: { label: 'Grabbed', status: 'queued' },
  downloadFolderImported: { label: 'Imported', status: 'ok' },
  movieFolderImported: { label: 'Imported', status: 'ok' },
  downloadFailed: { label: 'Download failed', status: 'error' },
  downloadIgnored: { label: 'Ignored', status: 'unmonitored' },
  movieFileDeleted: { label: 'File deleted', status: 'missing' },
  movieFileRenamed: { label: 'Renamed', status: 'unmonitored' },
  unknown: { label: 'Event', status: 'unmonitored' },
};

/** Grabs, imports and failures for one movie, newest first. */
export function MovieHistory({ movieId }: { movieId: number }) {
  const history = useMovieHistory(movieId);

  if (history.isError) {
    return (
      <EmptyState
        className={d.emptyTab}
        title="Couldn’t load history"
        description="Radarr didn’t answer."
        action={
          <Button size="sm" onClick={() => void history.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!history.data) return <RowsSkeleton />;
  if (history.data.length === 0) {
    return (
      <EmptyState
        className={d.emptyTab}
        title="No history"
        description="Grabs, imports and failures for this movie will show here."
      />
    );
  }

  const events = [...history.data].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return (
    <table className={d.rows} aria-label="History">
      <colgroup>
        <col style={{ width: '10rem' }} />
        <col />
        <col style={{ width: '9rem' }} />
        <col style={{ width: '8rem' }} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">Event</th>
          <th scope="col">Source title</th>
          <th scope="col">Quality</th>
          <th scope="col" className={d.numCol}>
            Date
          </th>
        </tr>
      </thead>
      <tbody>
        {events.map((e) => {
          const ev = EVENT[e.eventType ?? 'unknown'] ?? EVENT.unknown;
          const date = e.date ? new Date(e.date) : undefined;
          const message = e.data?.message;
          return (
            <tr key={e.id}>
              <td>
                <StatusDot status={ev.status} label={ev.label} />
              </td>
              <td
                title={
                  message ? `${e.sourceTitle ?? ''}\n${message}` : (e.sourceTitle ?? undefined)
                }
              >
                <span className={d.mono}>{e.sourceTitle ?? '—'}</span>
              </td>
              <td className={d.quiet}>{e.quality?.quality?.name ?? '—'}</td>
              <td
                className={`${d.numCol} ${d.quiet}`}
                title={date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : undefined}
              >
                {e.date ? formatRelativeDate(e.date) : '—'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
