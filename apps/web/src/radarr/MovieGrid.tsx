import {
  memo,
  useCallback,
  type FocusEventHandler,
  type KeyboardEventHandler,
  type Ref,
} from 'react';
import { CardGrid } from '../ui/CardGrid.js';
import { Poster } from '../ui/Poster.js';
import { StatusDot } from '../ui/StatusDot.js';
import type { ListItemProps } from '../ui/useListKeyboard.js';
import { STATUS_LABEL } from './MovieTable.js';
import { radarrImageUrl, type Movie } from './queries.js';
import type { StatusKey } from './status.js';
import * as s from './styles.js';

export interface MovieGridProps {
  movies: readonly Movie[];
  statusOf: (movie: Movie) => StatusKey;
  onOpen: (movie: Movie) => void;
  getItemProps: (index: number) => ListItemProps;
  containerProps: {
    ref: Ref<HTMLElement>;
    onKeyDown: KeyboardEventHandler<HTMLElement>;
    onFocus: FocusEventHandler<HTMLElement>;
    onBlur: FocusEventHandler<HTMLElement>;
  };
}

const keyOf = (m: Movie) => String(m.id);

/** Poster grid: art, title and year; a status dot only when something needs attention. */
export const MovieGrid = memo(function MovieGrid({
  movies,
  statusOf,
  onOpen,
  getItemProps,
  containerProps,
}: MovieGridProps) {
  const renderCard = useCallback(
    (movie: Movie) => <MovieCard movie={movie} status={statusOf(movie)} />,
    [statusOf],
  );
  return (
    <div className={`${s.scroller} ${s.gridWrap}`}>
      <CardGrid
        aria-label="Movies"
        items={movies}
        getKey={keyOf}
        renderCard={renderCard}
        minCardWidth="140px"
        getItemProps={getItemProps}
        containerProps={containerProps}
        onItemClick={onOpen}
      />
    </div>
  );
});

function MovieCard({ movie, status }: { movie: Movie; status: StatusKey }) {
  const title = movie.title ?? '';
  return (
    <div className={s.card}>
      <div className={s.cardArt}>
        <Poster src={radarrImageUrl(movie, 'poster')} title={title} />
        {status !== 'ok' && (
          <span className={s.cardDot}>
            <StatusDot status={status} label={STATUS_LABEL[status]} hideLabel />
          </span>
        )}
      </div>
      <div className={s.cardText}>
        <span className={`${s.cardTitle} ${s.ellipsis}`} title={title}>
          {title}
        </span>
        <span className={s.cardYear}>{movie.year || '—'}</span>
      </div>
    </div>
  );
}
