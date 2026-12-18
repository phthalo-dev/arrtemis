import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;
const tabular = appTokens.numeric.tabular.var;

/* ---- list ---- */

/** Dense rows: 32px, a step tighter than the movie list's compact 36px. */
export const row = style('arrtemis-torrents-row', {
  height: '32px',
  '& td': { paddingBlock: 0 },
});

export const name = style('arrtemis-torrents-name', {
  color: t.color.text.primary,
});

/** A numeric cell: tabular, right-aligned, never wraps, so changing digits don't move anything. */
export const num = style('arrtemis-torrents-num', {
  fontVariantNumeric: tabular,
  whiteSpace: 'nowrap',
});

export const progress = style('arrtemis-torrents-progress', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.sm,
  minWidth: 0,
});

export const track = style('arrtemis-torrents-track', {
  position: 'relative',
  flex: 1,
  minWidth: 0,
  height: '3px',
  borderRadius: '2px',
  overflow: 'hidden',
  backgroundColor: t.color.background.tertiary,
});

export const fill = style('arrtemis-torrents-fill', {
  position: 'absolute',
  insetBlock: 0,
  insetInlineStart: 0,
  borderRadius: 'inherit',
  '@media (prefers-reduced-motion: no-preference)': {
    transition: `width ${t.duration.medium} ${t.easing.standard}`,
  },
});

export const percent = style('arrtemis-torrents-percent', {
  flexShrink: 0,
  width: '4ch',
  textAlign: 'end',
  fontVariantNumeric: tabular,
  color: t.color.text.secondary,
});

/** Complete torrents: the bar recedes, the number is enough. */
export const done = style('arrtemis-torrents-done', {
  opacity: 0.45,
});

/* ---- header ---- */

export const speeds = style('arrtemis-torrents-speeds', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.md,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  fontVariantNumeric: tabular,
});

/** Fixed width, so the header doesn't shift as the totals change. */
export const speed = style('arrtemis-torrents-speed', {
  display: 'inline-flex',
  alignItems: 'baseline',
  justifyContent: 'flex-end',
  gap: '4px',
  minWidth: '9ch',
  whiteSpace: 'nowrap',
});

export const speedArrow = style('arrtemis-torrents-speed-arrow', {
  color: t.color.text.secondary,
  opacity: 0.7,
});

export const toolbar = style('arrtemis-torrents-toolbar', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: t.space.sm,
  flex: 1,
  minWidth: 0,
});

export const tabs = style('arrtemis-torrents-tabs', {
  '& [role="radio"]': { gap: t.space.xs },
});

export const tabLabel = style('arrtemis-torrents-tab-label', {
  display: 'inline-flex',
  alignItems: 'baseline',
  gap: '6px',
});

export const tabCount = style('arrtemis-torrents-tab-count', {
  fontSize: t.fontSize.xs,
  color: t.color.text.secondary,
  fontVariantNumeric: tabular,
});

export const category = style('arrtemis-torrents-category', {
  width: '10rem',
});

export const search = style('arrtemis-torrents-search', {
  width: '14rem',
  maxWidth: '100%',
});

/* ---- drawer ---- */

export const drawerTitle = style('arrtemis-torrent-title', {
  margin: 0,
  fontSize: t.fontSize.md,
  fontWeight: 600,
  lineHeight: 1.35,
  overflowWrap: 'anywhere',
  letterSpacing: appTokens.tracking.tight,
});

export const drawerBody = style('arrtemis-torrent-body', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xl,
});

export const summary = style('arrtemis-torrent-summary', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.sm,
});

export const summaryLine = style('arrtemis-torrent-summary-line', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.md,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  fontVariantNumeric: tabular,
});

export const summaryEnd = style('arrtemis-torrent-summary-end', {
  marginInlineStart: 'auto',
});

export const actions = style('arrtemis-torrent-actions', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.xs,
});

export const hash = style('arrtemis-torrent-hash', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.xs,
  minWidth: 0,
  // A 40-digit hash fits on one line at the drawer's width.
  '& > span:first-child': {
    minWidth: 0,
    overflowWrap: 'anywhere',
    fontSize: t.fontSize.xs,
  },
});

/** The movie detail's definition list, with a narrower label column for the drawer. */
export const details = style('arrtemis-torrent-details', {
  '& > div:nth-child(n)': { gridTemplateColumns: '7.5rem minmax(0, 1fr)' },
});

export const removed = style('arrtemis-torrent-removed', {
  paddingBlock: t.space.xxl,
});

export const deleteWarning = style('arrtemis-torrent-delete-warning', {
  color: 'var(--var-ui-status-error)',
});

export const deleteBody = style('arrtemis-torrent-delete-body', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.md,
});

export const deleteName = style('arrtemis-torrent-delete-name', {
  fontWeight: 500,
  color: t.color.text.primary,
  overflowWrap: 'anywhere',
});
