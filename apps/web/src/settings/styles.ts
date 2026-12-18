import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';
import { keyframes } from 'typestyles';

const { style } = typestyles;

const slideIn = keyframes.create('arrtemis-save-bar-in', {
  from: { opacity: 0, transform: 'translateY(8px)' },
  to: { opacity: 1, transform: 'translateY(0)' },
});
const t = designTokens;

export const page = style('arrtemis-settings-page', {
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100%',
  paddingInline: t.space.xl,
});

export const body = style('arrtemis-settings-body', {
  flex: 1,
  display: 'grid',
  gridTemplateColumns: '180px minmax(0, 1fr)',
  gap: t.space.xl,
  alignItems: 'start',
  paddingTop: t.space.md,
});

export const nav = style('arrtemis-settings-nav', {
  position: 'sticky',
  top: t.space.md,
  display: 'flex',
  flexDirection: 'column',
  gap: '1px',
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

const navItemBase = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: t.space.sm,
  height: '28px',
  paddingInline: t.space.sm,
  borderRadius: t.radius.sm,
  fontSize: t.fontSize.sm,
  textDecoration: 'none',
} as const;

export const navLink = style('arrtemis-settings-nav-link', {
  ...navItemBase,
  color: t.color.text.secondary,
  transition: `background-color ${t.duration.fast}, color ${t.duration.fast}`,
  '&:hover': { backgroundColor: t.color.background.subtle, color: t.color.text.primary },
  '&:focus-visible': { outline: `2px solid ${t.color.border.focus}`, outlineOffset: '-2px' },
  '&[aria-current="page"]': {
    backgroundColor: t.color.background.secondary,
    color: t.color.text.primary,
    fontWeight: 500,
  },
});

export const navDisabled = style('arrtemis-settings-nav-disabled', {
  ...navItemBase,
  color: t.color.text.secondary,
  opacity: 0.6,
  cursor: 'default',
});

export const phaseHint = style('arrtemis-settings-phase', {
  fontSize: t.fontSize.xs,
  color: t.color.text.secondary,
});

/** The content column: capped width, with room at the bottom for the sticky save bar. */
export const content = style('arrtemis-settings-content', {
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  maxWidth: '720px',
});

export const group = style('arrtemis-settings-group', {
  // Every group, the first included, keeps the same space between its legend and its fields.
  paddingTop: t.space.lg,
  paddingBottom: t.space.md,
  '& + &': { borderTop: `1px solid ${t.color.border.subtle}` },
  '& > legend': {
    fontSize: t.fontSize.xs,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: appTokens.tracking.wordmark,
    color: t.color.text.secondary,
  },
});

export const fields = style('arrtemis-settings-fields', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.lg,
});

export const switchField = style('arrtemis-settings-switch', {
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
});

export const desc = style('arrtemis-settings-desc', {
  margin: 0,
  paddingInlineStart: '48px',
  fontSize: t.fontSize.xs,
  color: t.color.text.secondary,
  lineHeight: 1.45,
});

export const overview = style('arrtemis-settings-overview', {
  display: 'flex',
  flexDirection: 'column',
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const overviewRow = style('arrtemis-settings-overview-row', {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: t.space.md,
  paddingBlock: t.space.sm,
  borderBottom: `1px solid ${t.color.border.subtle}`,
  textDecoration: 'none',
  color: 'inherit',
});

export const overviewLink = style('arrtemis-settings-overview-link', {
  '&:hover [data-title]': { textDecoration: 'underline', textUnderlineOffset: '2px' },
  '&:focus-visible': { outline: `2px solid ${t.color.border.focus}`, outlineOffset: '-2px' },
});

export const overviewTitle = style('arrtemis-settings-overview-title', {
  display: 'block',
  fontSize: t.fontSize.sm,
  fontWeight: 500,
  color: t.color.text.primary,
});

export const overviewText = style('arrtemis-settings-overview-text', {
  display: 'block',
  fontSize: t.fontSize.xs,
  color: t.color.text.secondary,
});

export const overviewDim = style('arrtemis-settings-overview-dim', { opacity: 0.7 });

export const formError = style('arrtemis-settings-form-error', {
  margin: 0,
  padding: `${t.space.sm} ${t.space.md}`,
  borderRadius: t.radius.md,
  border: '1px solid var(--var-ui-status-error)',
  fontSize: t.fontSize.sm,
  color: t.color.text.primary,
});

/* ---- save bar ---- */

export const saveBarWrap = style('arrtemis-save-bar-wrap', {
  position: 'sticky',
  bottom: 0,
  zIndex: 2,
  marginTop: 'auto',
  paddingBlock: t.space.md,
  pointerEvents: 'none',
  // Content scrolling under the bar fades out instead of showing through its gutters.
  background: `linear-gradient(to bottom, transparent, var(--var-ui-app-shell-background) 45%)`,
});

export const saveBar = style('arrtemis-save-bar', {
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: t.space.sm,
  paddingBlock: t.space.sm,
  paddingInline: t.space.md,
  backgroundColor: t.color.background.elevated,
  border: `1px solid ${t.color.border.strong}`,
  borderRadius: t.radius.lg,
  '@media (prefers-reduced-motion: no-preference)': {
    animation: `${slideIn} ${t.duration.medium} ${t.easing.standard}`,
  },
});

export const saveError = style('arrtemis-save-bar-error', {
  flexBasis: '100%',
  margin: 0,
  fontSize: t.fontSize.sm,
  color: 'var(--var-ui-status-error)',
});

export const saveLabel = style('arrtemis-save-bar-label', {
  flex: 1,
  display: 'inline-flex',
  alignItems: 'center',
  gap: t.space.sm,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  '&::before': {
    content: '""',
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: 'var(--var-ui-status-queued)',
  },
});
