import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;

export {
  empty,
  ellipsis,
  header,
  muted,
  page,
  row,
  scroller,
  skeletonRow,
  table,
  tabular,
  toolbarEnd,
} from '../ui/listStyles.js';

/* ---- list ---- */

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
