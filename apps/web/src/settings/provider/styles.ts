import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;

export const form = style('arrtemis-provider-form', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.lg,
  width: '100%',
  maxWidth: '36rem',
});

export const fieldStack = style('arrtemis-provider-fields', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.md,
});

export const actions = style('arrtemis-provider-actions', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: t.space.sm,
});

export const spacer = style('arrtemis-provider-spacer', { flex: 1 });

export const switchRow = style('arrtemis-provider-switch-row', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
});

export const hint = style('arrtemis-provider-hint', {
  margin: 0,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
});
