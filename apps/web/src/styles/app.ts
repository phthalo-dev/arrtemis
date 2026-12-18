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

/** Full-viewport centring for whole-app states (server unreachable). */
export const centerScreen = style('arrtemis-center-screen', {
  minHeight: '100dvh',
  display: 'grid',
  placeItems: 'center',
  padding: t.space.lg,
  backgroundColor: t.color.background.app,
});

/** A service gate or setup message, centred in the main area. */
export const gate = style('arrtemis-gate', {
  minHeight: '100%',
  display: 'grid',
  placeItems: 'center',
  padding: t.space.xl,
});

/** A page in the main area. */
export const page = style('arrtemis-page', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
  paddingBlock: t.space.lg,
  paddingInline: t.space.xl,
});

export const pageTitle = style('arrtemis-page-title', {
  margin: 0,
  fontSize: t.fontSize.lg,
  fontWeight: 600,
  letterSpacing: appTokens.tracking.tight,
  color: t.color.text.primary,
});

/** Sidebar footer: theme toggle, then sign-out pushed to the end. */
export const sidebarFooter = style('arrtemis-sidebar-footer', {
  flex: 1,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: t.space.sm,
});

export const tabular = style('arrtemis-tabular', {
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

/** The shortcut sheet: one group heading, then a row per shortcut. */
export const sheetGroup = style('arrtemis-sheet-group', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
  margin: 0,
  padding: 0,
  listStyle: 'none',
});

export const sheetHeading = style('arrtemis-sheet-heading', {
  margin: 0,
  paddingTop: t.space.md,
  fontSize: t.fontSize.sm,
  fontWeight: 600,
  color: t.color.text.secondary,
});

export const sheetRow = style('arrtemis-sheet-row', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: t.space.md,
});

export const sheetKeys = style('arrtemis-sheet-keys', {
  display: 'inline-flex',
  gap: t.space.xs,
});
