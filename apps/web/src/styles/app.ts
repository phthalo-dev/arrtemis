import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

const { style } = typestyles;
const t = designTokens;

/** Full-viewport centring for the login screen. */
export const authScreen = style('arrtemis-auth-screen', {
  minHeight: '100dvh',
  display: 'grid',
  placeItems: 'center',
  padding: t.space.lg,
  backgroundColor: t.color.background.app,
});

export const authCard = style('arrtemis-auth-card', {
  width: '100%',
  maxWidth: '20rem',
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.lg,
  padding: t.space.xl,
  backgroundColor: t.color.background.surface,
  border: `1px solid ${t.color.border.default}`,
  borderRadius: t.radius.lg,
});

/** The product name set as a quiet wordmark: text, no logo asset. */
export const wordmark = style('arrtemis-wordmark', {
  margin: 0,
  fontSize: t.fontSize.lg,
  fontWeight: 600,
  letterSpacing: appTokens.tracking.wordmark,
  color: t.color.text.primary,
  lineHeight: 1,
});

export const authHeader = style('arrtemis-auth-header', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
});

export const authForm = style('arrtemis-auth-form', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.md,
});

export const fullWidth = style('arrtemis-full-width', { width: '100%' });

/** Placeholder shell until Task 12: a hairline top bar holding the wordmark. */
export const shell = style('arrtemis-shell', {
  minHeight: '100dvh',
  backgroundColor: t.color.background.app,
});

export const shellBar = style('arrtemis-shell-bar', {
  height: '2.75rem',
  display: 'flex',
  alignItems: 'center',
  paddingInline: t.space.lg,
  borderBottom: `1px solid ${t.color.border.default}`,
  backgroundColor: t.color.background.surface,
});

export const tabular = style('arrtemis-tabular', {
  fontVariantNumeric: appTokens.numeric.tabular.var,
});
