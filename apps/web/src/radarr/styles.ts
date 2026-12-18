import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;

/** The movie list page: the header stays put and the list scrolls beneath it. */
export const page = style('arrtemis-movies-page', {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  minHeight: 0,
  paddingInline: t.space.xl,
});

export const header = style('arrtemis-movies-header', {
  flexShrink: 0,
});

/** The scrolling region under the header (the table root, or the grid's wrapper). */
export const scroller = style('arrtemis-movies-scroller', {
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  paddingBottom: t.space.xl,
});

export const toolbarEnd = style('arrtemis-movies-toolbar-end', {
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

export const tabular = style('arrtemis-movies-tabular', {
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

export const muted = style('arrtemis-movies-muted', {
  color: t.color.text.secondary,
});

/* ---- list ---- */

export const table = style('arrtemis-movies-table', {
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

export const row = style('arrtemis-movies-row', {
  cursor: 'default',
  outline: 'none',
  transition: `background-color ${t.duration.fast}`,
  '&:hover': { backgroundColor: t.color.background.subtle },
  '&:focus-visible, &:focus-within:has(:focus-visible)': {
    backgroundColor: t.color.background.secondary,
    boxShadow: `inset 2px 0 0 ${t.color.border.focus}`,
  },
});

export const rowHeight = {
  compact: style('arrtemis-movies-row-compact', { height: '36px' }),
  comfortable: style('arrtemis-movies-row-comfortable', { height: '44px' }),
};

export const titleCell = style('arrtemis-movies-title-cell', {
  fontWeight: 500,
  color: t.color.text.primary,
});

export const titleLink = style('arrtemis-movies-title-link', {
  color: 'inherit',
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: '2px' },
});

export const skeletonRow = style('arrtemis-movies-skeleton-row', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.lg,
  height: '36px',
  paddingInline: t.space.xs,
  borderBottom: `1px solid ${t.color.border.subtle}`,
});

/* ---- grid ---- */

export const gridWrap = style('arrtemis-movies-grid', {
  paddingTop: t.space.md,
});

export const card = style('arrtemis-movies-card', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
});

export const cardArt = style('arrtemis-movies-card-art', {
  position: 'relative',
  transition: `transform ${t.duration.fast} ${t.easing.standard}, filter ${t.duration.fast}`,
  '[role="listitem"]:hover &': { filter: 'brightness(1.08)' },
  '@media (prefers-reduced-motion: no-preference)': {
    '[role="listitem"]:hover &': { transform: 'translateY(-1px)' },
  },
});

export const cardDot = style('arrtemis-movies-card-dot', {
  position: 'absolute',
  top: t.space.xs,
  insetInlineEnd: `${t.space.xs}`,
  display: 'grid',
  placeItems: 'center',
  width: '15px',
  height: '15px',
  borderRadius: '50%',
  backgroundColor: t.color.background.app,
});

export const cardText = style('arrtemis-movies-card-text', {
  display: 'flex',
  flexDirection: 'column',
  gap: '1px',
  minWidth: 0,
  paddingInline: '2px',
  lineHeight: 1.3,
});

export const cardTitle = style('arrtemis-movies-card-title', {
  fontSize: t.fontSize.sm,
  fontWeight: 500,
  color: t.color.text.primary,
});

export const cardYear = style('arrtemis-movies-card-year', {
  fontSize: t.fontSize.xs,
  color: t.color.text.secondary,
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

/* ---- empty / error ---- */

export const empty = style('arrtemis-movies-empty', {
  paddingBlock: t.space.xxxl,
});

/* ---- view options ---- */

export const viewOptions = style('arrtemis-movies-view-options', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.md,
  padding: t.space.md,
  minWidth: '13rem',
});

export const viewOptionsHeading = style('arrtemis-movies-view-options-heading', {
  margin: 0,
  marginBottom: t.space.xs,
  fontSize: t.fontSize.xs,
  fontWeight: 500,
  color: t.color.text.secondary,
});

export const viewOptionsColumns = style('arrtemis-movies-view-options-columns', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
});
