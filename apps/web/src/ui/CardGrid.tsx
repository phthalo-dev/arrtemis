/**
 * CardGrid: a responsive grid of cards (posters, thumbnails) that fills the row with as many
 * columns as fit, each at least `minCardWidth` wide.
 *
 * DRAFT of a Var UI primitive, to move to Var UI with
 * https://github.com/phthalo-dev/var-ui/issues/477. Keep it general: items and their rendering
 * come in through props; keyboard focus is the caller's (pass `getItemProps`/`containerProps`
 * from a roving-focus hook).
 */
import { designTokens, typestyles } from '@var-ui/core';
import { memo, type HTMLAttributes, type ReactNode, type Ref } from 'react';

const { style } = typestyles;
const t = designTokens;

export interface CardGridProps<T> {
  items: readonly T[];
  /** Stable key per item (an entity id), so cards keep their DOM (and focus) across updates. */
  getKey: (item: T) => string;
  /** Card content. Keep it stable (`useCallback`): cards are memoized on item and index. */
  renderCard: (item: T, index: number) => ReactNode;
  /** Accessible name of the list. */
  'aria-label': string;
  /** Smallest card width; columns are added as the container grows. @default 140px */
  minCardWidth?: string;
  /** Space between cards. @default md */
  gap?: 'sm' | 'md' | 'lg';
  /** Extra attributes per card wrapper (roving `tabIndex`, `data-*`). */
  getItemProps?: (index: number) => HTMLAttributes<HTMLElement>;
  /** Props for the list element (`ref`, `onKeyDown`, `onFocus`). */
  containerProps?: HTMLAttributes<HTMLElement> & { ref?: Ref<HTMLElement> };
  /** Activates a card (click). */
  onItemClick?: (item: T, index: number) => void;
  className?: string;
}

export function CardGrid<T>({
  items,
  getKey,
  renderCard,
  'aria-label': label,
  minCardWidth = '140px',
  gap = 'md',
  getItemProps,
  containerProps,
  onItemClick,
  className,
}: CardGridProps<T>) {
  const { ref, ...rest } = containerProps ?? {};
  return (
    <div
      {...rest}
      ref={ref as Ref<HTMLDivElement>}
      role="list"
      aria-label={label}
      className={[s.grid, s.gap[gap], className].filter(Boolean).join(' ')}
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${minCardWidth}, 100%), 1fr))` }}
    >
      {items.map((item, index) => (
        <Card
          key={getKey(item)}
          item={item}
          index={index}
          renderCard={renderCard as (item: unknown, index: number) => ReactNode}
          getItemProps={getItemProps}
          onItemClick={onItemClick as ((item: unknown, index: number) => void) | undefined}
        />
      ))}
    </div>
  );
}

const Card = memo(function Card({
  item,
  index,
  renderCard,
  getItemProps,
  onItemClick,
}: {
  item: unknown;
  index: number;
  renderCard: (item: unknown, index: number) => ReactNode;
  getItemProps?: CardGridProps<unknown>['getItemProps'];
  onItemClick?: (item: unknown, index: number) => void;
}) {
  return (
    <div
      role="listitem"
      className={s.card}
      {...getItemProps?.(index)}
      onClick={onItemClick ? () => onItemClick(item, index) : undefined}
    >
      {renderCard(item, index)}
    </div>
  );
});

const s = {
  grid: style('arrtemis-cardgrid', {
    display: 'grid',
    alignItems: 'start',
  }),
  gap: {
    sm: style('arrtemis-cardgrid-gap-sm', { gap: t.space.sm }),
    md: style('arrtemis-cardgrid-gap-md', { gap: `${t.space.lg} ${t.space.md}` }),
    lg: style('arrtemis-cardgrid-gap-lg', { gap: t.space.lg }),
  },
  card: style('arrtemis-cardgrid-card', {
    minWidth: 0,
    borderRadius: t.radius.md,
    outline: 'none',
    cursor: 'pointer',
    '&:focus-visible': {
      outline: `2px solid ${t.color.border.focus}`,
      outlineOffset: '3px',
    },
  }),
};
