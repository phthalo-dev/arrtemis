import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;

export const dotRow = style('arrtemis-status', {
  display: 'inline-flex',
  alignItems: 'center',
  gap: t.space.xs,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  whiteSpace: 'nowrap',
});

export const dot = style('arrtemis-status-dot', {
  width: '7px',
  height: '7px',
  flexShrink: 0,
  borderRadius: '50%',
});

export const dotColor = {
  ok: style('arrtemis-status-ok', { backgroundColor: 'var(--var-ui-status-ok)' }),
  missing: style('arrtemis-status-missing', { backgroundColor: 'var(--var-ui-status-missing)' }),
  queued: style('arrtemis-status-queued', { backgroundColor: 'var(--var-ui-status-queued)' }),
  unmonitored: style('arrtemis-status-unmonitored', {
    backgroundColor: 'var(--var-ui-status-unmonitored)',
  }),
  error: style('arrtemis-status-error', { backgroundColor: 'var(--var-ui-status-error)' }),
} as const;

export const srOnly = style('arrtemis-sr-only', {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
});

export const posterFrame = style('arrtemis-poster', {
  position: 'relative',
  width: '100%',
  overflow: 'hidden',
  borderRadius: t.radius.md,
  border: `1px solid ${t.color.border.default}`,
  backgroundColor: t.color.background.surface,
});

export const posterImg = style('arrtemis-poster-img', {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
});

export const posterSkeleton = style('arrtemis-poster-skeleton', {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
});

export const posterFallback = style('arrtemis-poster-fallback', {
  position: 'absolute',
  inset: 0,
  display: 'grid',
  placeItems: 'center',
  padding: t.space.sm,
  textAlign: 'center',
  fontSize: t.fontSize.sm,
  fontWeight: 500,
  color: t.color.text.secondary,
  overflow: 'hidden',
});

export const posterFallbackText = style('arrtemis-poster-fallback-text', {
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
});

export const header = style('arrtemis-page-header', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.md,
  paddingBlock: t.space.sm,
  borderBottom: `1px solid ${t.color.border.default}`,
});

export const headerTitle = style('arrtemis-page-header-title', {
  margin: 0,
  fontSize: t.fontSize.lg,
  fontWeight: 600,
  letterSpacing: appTokens.tracking.tight,
  color: t.color.text.primary,
});

export const headerCount = style('arrtemis-page-header-count', {
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

export const headerActions = style('arrtemis-page-header-actions', {
  marginInlineStart: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: t.space.sm,
});

export const headerToolbar = style('arrtemis-page-header-toolbar', {
  display: 'flex',
  alignItems: 'center',
  gap: t.space.sm,
  paddingBlock: t.space.sm,
});

/*
 * Var UI 0.14 fixes, kept here until they land upstream.
 */

/**
 * `NumberInput`: the stepper's two buttons are padded and line-height 1, so the column outgrows
 * the fixed-height input beside it. Unpadded, they split the input's height between them.
 */
export const numberInput = style('arrtemis-number-input', {
  '& [slot="decrement"], & [slot="increment"]': {
    flex: 1,
    display: 'grid',
    placeItems: 'center',
    minHeight: 0,
    paddingBlock: 0,
  },
});

/**
 * `Tokenizer`: the token's remove button is a native button with no reset, so it renders with the
 * browser's grey fill and bevel. Quiet it to a bare icon; Var UI's own hover fill still applies.
 */
export const tokenizer = style('arrtemis-tokenizer', {
  '& [slot="remove"]': {
    appearance: 'none',
    border: 'none',
    padding: '1px',
    margin: 0,
    color: t.color.text.secondary,
  },
  '& [slot="remove"]:not([data-hovered])': { backgroundColor: 'transparent' },
  '& [slot="remove"][data-hovered]': { color: t.color.text.primary },
});
