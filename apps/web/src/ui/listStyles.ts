import { designTokens, typestyles } from '@var-ui/core';

export { tabular } from '../styles/app.js';

const { style } = typestyles;
const t = designTokens;

/*
 * Shared by the list screens (movies, torrents): a fixed header over a scrolling table with
 * sticky, quiet column heads and hairline rows.
 */

/** A list page: the header stays put and the list scrolls beneath it. */
export const page = style('arrtemis-list-page', {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  minHeight: 0,
  paddingInline: t.space.xl,
});

export const header = style('arrtemis-list-header', {
  flexShrink: 0,
});

/** The scrolling region under the header (the table root, or the grid's wrapper). */
export const scroller = style('arrtemis-list-scroller', {
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  paddingBottom: t.space.xl,
});

export const toolbarEnd = style('arrtemis-list-toolbar-end', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.xs,
});

export const ellipsis = style('arrtemis-ellipsis', {
  display: 'block',
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const muted = style('arrtemis-list-muted', {
  color: t.color.text.secondary,
});

export const table = style('arrtemis-list-table', {
  // Row dividers a step quieter than the default hairline.
  '--var-ui-table-bordercolor': t.color.border.subtle,
  // The column header stays visible while the rows scroll.
  '& thead th': {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    // Opaque, so rows scroll under it; the shell's own background, whatever its variant.
    backgroundColor: 'var(--var-ui-app-shell-background)',
    fontWeight: 500,
    fontSize: t.fontSize.xs,
    color: t.color.text.secondary,
    height: '28px',
  },
  '& thead th button': {
    font: 'inherit',
    color: 'inherit',
  },
  // End-aligned (numeric) heads hang the sort arrow off the label's start, out of flow, so the
  // label lines up with the right edge of the numbers whether the arrow shows or not.
  '& thead th[data-align="end"] button': {
    position: 'relative',
  },
  '& thead th[data-align="end"] button > :last-child': {
    position: 'absolute',
    insetBlock: 0,
    insetInlineEnd: '100%',
    marginBlock: 'auto',
    marginInlineEnd: `${t.space.xxs}`,
  },
  '& thead th[aria-sort="ascending"], & thead th[aria-sort="descending"]': {
    color: t.color.text.primary,
  },
  // Unsorted columns keep their sort affordance quiet until hovered.
  '& thead th[aria-sort="none"] button > :last-child': {
    opacity: 0,
    transition: `opacity ${t.duration.fast}`,
  },
  '& thead th[aria-sort="none"]:hover button > :last-child': {
    opacity: 0.6,
  },
  '& td, & th': {
    paddingInline: t.space.sm,
  },
  '& td:first-child, & th:first-child': {
    paddingInlineStart: `${t.space.xs}`,
  },
});

export const row = style('arrtemis-list-row', {
  cursor: 'default',
  outline: 'none',
  transition: `background-color ${t.duration.fast}`,
  '&:hover': { backgroundColor: t.color.background.subtle },
  '&:focus-visible, &:focus-within:has(:focus-visible)': {
    backgroundColor: t.color.background.secondary,
    boxShadow: `inset 2px 0 0 ${t.color.border.focus}`,
  },
});

export const skeletonRow = style('arrtemis-list-skeleton-row', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.lg,
  height: '36px',
  paddingInline: t.space.xs,
  borderBottom: `1px solid ${t.color.border.subtle}`,
});

export const empty = style('arrtemis-list-empty', {
  paddingBlock: t.space.xxxl,
});
