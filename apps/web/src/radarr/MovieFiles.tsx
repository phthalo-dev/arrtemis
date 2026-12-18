import { Button, EmptyState, Skeleton } from '@var-ui/react';
import { formatBytes, formatRelativeDate } from '../ui/format.js';
import * as d from './detailStyles.js';
import { useMovieFiles } from './queries.js';

const longDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date.toLocaleString();
};

/** The movie's files on disk: relative path, quality, size, languages and when it was added. */
export function MovieFiles({ movieId }: { movieId: number }) {
  const files = useMovieFiles(movieId);

  if (files.isError) {
    return (
      <EmptyState
        className={d.emptyTab}
        title="Couldn’t load files"
        description="Radarr didn’t answer."
        action={
          <Button size="sm" onClick={() => void files.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!files.data) return <RowsSkeleton />;
  if (files.data.length === 0) {
    return (
      <EmptyState
        className={d.emptyTab}
        title="No file"
        description="Radarr hasn’t imported a file for this movie yet."
      />
    );
  }

  return (
    <table className={d.rows} aria-label="Files">
      <colgroup>
        <col />
        <col style={{ width: '9rem' }} />
        <col style={{ width: '6rem' }} />
        <col style={{ width: '8rem' }} />
        <col style={{ width: '8rem' }} />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">Relative path</th>
          <th scope="col">Quality</th>
          <th scope="col" className={d.numCol}>
            Size
          </th>
          <th scope="col">Languages</th>
          <th scope="col" className={d.numCol}>
            Added
          </th>
        </tr>
      </thead>
      <tbody>
        {files.data.map((f) => {
          const languages = (f.languages ?? []).map((l) => l.name).filter(Boolean);
          return (
            <tr key={f.id}>
              <td title={f.path ?? undefined}>
                <span className={d.mono}>{f.relativePath ?? '—'}</span>
              </td>
              <td>{f.quality?.quality?.name ?? '—'}</td>
              <td className={d.numCol}>{f.size ? formatBytes(f.size) : '—'}</td>
              <td className={d.quiet}>{languages.length ? languages.join(', ') : '—'}</td>
              <td
                className={`${d.numCol} ${d.quiet}`}
                title={f.dateAdded ? longDate(f.dateAdded) : undefined}
              >
                {f.dateAdded ? formatRelativeDate(f.dateAdded) : '—'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function RowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton
          key={i}
          style={{ height: '14px', marginBlock: '13px', width: `${80 - i * 15}%` }}
        />
      ))}
    </div>
  );
}
