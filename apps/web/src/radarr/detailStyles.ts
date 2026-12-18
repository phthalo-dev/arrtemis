import { appTokens } from '@arrtemis/theme';
import { designTokens, recipeVars, tabs, typestyles } from '@var-ui/core';

export { gate as notFound } from '../styles/app.js';
export { muted as quiet } from './styles.js';

const { style } = typestyles;
const t = designTokens;

/** The main area's own background, so the band fades into exactly what sits below it. */
const pageBg = `var(--var-ui-app-shell-background, ${t.color.background.app})`;
const BAND = '220px';
const POSTER = '160px';
/** How far the poster and title block rise into the band. */
const OVERLAP = '112px';

/**
 * The movie page. `--movie-accent` (set inline from the poster, when it can be read) tints the
 * active tab's underline only; without it the theme accent is used.
 */
export const page = style('arrtemis-movie-page', {
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100%',
  paddingBottom: t.space.xxl,
});

/* ---- backdrop band ---- */

export const band = style('arrtemis-movie-band', {
  position: 'relative',
  height: BAND,
  flexShrink: 0,
  overflow: 'hidden',
  backgroundColor: pageBg,
  // No art: a plain raised surface, settling into the page the same way the art does.
  '&[data-art="none"]': {
    backgroundImage: `linear-gradient(180deg, ${t.color.background.secondary} 0%, ${t.color.background.subtle} 55%, ${pageBg} 100%)`,
  },
});

export const bandImg = style('arrtemis-movie-band-img', {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  objectPosition: 'center 30%',
  opacity: 0,
  transition: `opacity ${t.duration.slow} ${t.easing.standard}`,
  '&[data-loaded]': { opacity: 0.34 },
});

/** Fades the art into the page: lightly at the top, fully by the band's bottom edge. */
export const bandFade = style('arrtemis-movie-band-fade', {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  background: [
    `linear-gradient(180deg, color-mix(in oklab, ${pageBg} 35%, transparent) 0%, color-mix(in oklab, ${pageBg} 55%, transparent) 45%, ${pageBg} 100%)`,
  ].join(','),
});

export const crumb = style('arrtemis-movie-crumb', {
  position: 'relative',
  minWidth: 0,
  display: 'flex',
  alignItems: 'center',
  gap: t.space.xs,
  paddingInline: t.space.xl,
  paddingTop: t.space.md,
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
});

export const crumbLink = style('arrtemis-movie-crumb-link', {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '2px',
  color: 'inherit',
  textDecoration: 'none',
  borderRadius: t.radius.sm,
  transition: `color ${t.duration.fast}`,
  '&:hover': { color: t.color.text.primary },
  '&:focus-visible': { outline: `2px solid ${t.color.border.focus}`, outlineOffset: '2px' },
});

export const crumbSep = style('arrtemis-movie-crumb-sep', {
  color: t.color.border.strong,
});

export const crumbCurrent = style('arrtemis-movie-crumb-current', {
  minWidth: 0,
  maxWidth: '48ch',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: t.color.text.secondary,
});

/* ---- hero: poster, title block, actions ---- */

export const hero = style('arrtemis-movie-hero', {
  position: 'relative',
  display: 'grid',
  gridTemplateColumns: `${POSTER} minmax(0, 1fr) auto`,
  gridTemplateAreas: '"poster title actions"',
  alignItems: 'end',
  columnGap: t.space.xl,
  rowGap: t.space.md,
  // Narrow main areas: the actions drop under the title block, still beside the poster.
  '@media (max-width: 1100px)': {
    gridTemplateColumns: `${POSTER} minmax(0, 1fr)`,
    gridTemplateAreas: '"poster title" "poster actions"',
  },
  marginTop: `calc(-1 * ${OVERLAP})`,
  paddingInline: t.space.xl,
});

export const poster = style('arrtemis-movie-poster', {
  gridArea: 'poster',
  alignSelf: 'start',
  width: POSTER,
  // A hairline ring separates the poster from busy art behind it.
  boxShadow: `0 0 0 1px ${t.color.border.default}, 0 12px 32px -12px color-mix(in oklab, ${pageBg} 80%, transparent)`,
  borderRadius: t.radius.md,
});

export const titleBlock = style('arrtemis-movie-title-block', {
  gridArea: 'title',
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xs,
  minWidth: 0,
  paddingBottom: '2px',
});

export const title = style('arrtemis-movie-title', {
  margin: 0,
  fontSize: '1.625rem',
  lineHeight: 1.2,
  fontWeight: 600,
  letterSpacing: appTokens.tracking.tight,
  color: t.color.text.primary,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
});

export const meta = style('arrtemis-movie-meta', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: t.space.sm,
  rowGap: '2px',
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

/** A middot between siblings, drawn so it never reaches the accessible text. */
export const dotted = style('arrtemis-movie-dotted', {
  '& > * + *::before': {
    content: '"·"',
    marginInlineEnd: `${t.space.sm}`,
    color: `${t.color.text.secondary}`,
    opacity: 0.6,
  },
});

export const cert = style('arrtemis-movie-cert', {
  paddingInline: '5px',
  lineHeight: '16px',
  fontSize: t.fontSize.xs,
  fontWeight: 500,
  border: `1px solid ${t.color.border.strong}`,
  borderRadius: t.radius.sm,
});

export const genres = style('arrtemis-movie-genres', {
  display: 'flex',
  flexWrap: 'wrap',
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  '& > * + *::before': { content: '", "' },
});

export const statusLine = style('arrtemis-movie-status-line', {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: t.space.sm,
  marginTop: '2px',
  fontSize: t.fontSize.sm,
  color: t.color.text.secondary,
  fontVariantNumeric: appTokens.numeric.tabular.var,
});

export const actions = style('arrtemis-movie-actions', {
  gridArea: 'actions',
  display: 'flex',
  alignItems: 'center',
  gap: t.space.xs,
  paddingBottom: '2px',
});

export const actionsDivider = style('arrtemis-movie-actions-divider', {
  width: '1px',
  height: '16px',
  marginInline: t.space.xs,
  backgroundColor: t.color.border.default,
});

/* ---- tabs ---- */

const tabVars = recipeVars(tabs);

export const tabsWrap = style('arrtemis-movie-tabs', {
  marginTop: t.space.xl,
  paddingInline: t.space.xl,
  '& [role="tablist"]': {
    [tabVars.tabIndicatorColor.name]: `var(--movie-accent, ${t.color.tone.accent.foreground})`,
  },
  '& [role="tabpanel"]': {
    paddingTop: t.space.md,
    outline: 'none',
  },
});

/* ---- overview ---- */

export const overviewGrid = style('arrtemis-movie-overview', {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(14rem, 18rem)',
  gap: t.space.xxl,
  alignItems: 'start',
});

export const overviewMain = style('arrtemis-movie-overview-main', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.xl,
  minWidth: 0,
});

export const overviewText = style('arrtemis-movie-overview-text', {
  margin: 0,
  maxWidth: '68ch',
  fontSize: t.fontSize.md,
  lineHeight: 1.6,
  color: t.color.text.primary,
});

export const sectionHeading = style('arrtemis-movie-section-heading', {
  margin: 0,
  marginBottom: t.space.sm,
  fontSize: t.fontSize.xs,
  fontWeight: 500,
  color: t.color.text.secondary,
});

/** Var UI `DescriptionList` (single column, labels at the start), tightened into hairline rows. */
export const details = style('arrtemis-movie-details', {
  gap: 0,
  '& > div': {
    gridTemplateColumns: '9rem minmax(0, 1fr)',
    paddingBlock: '7px',
    borderBottom: `1px solid ${t.color.border.subtle}`,
  },
  '& > div:first-of-type': { borderTop: `1px solid ${t.color.border.subtle}` },
  '& dt': { fontWeight: 400 },
  '& dd': {
    fontVariantNumeric: appTokens.numeric.tabular.var,
    overflowWrap: 'anywhere',
  },
});

export const mono = style('arrtemis-movie-mono', {
  fontFamily: `${t.fontFamily.mono}`,
  fontSize: '0.875em',
});

export const ratings = style('arrtemis-movie-ratings', {
  display: 'flex',
  flexWrap: 'wrap',
  columnGap: t.space.md,
});

export const ratingSource = style('arrtemis-movie-rating-source', {
  marginInlineEnd: '4px',
  color: t.color.text.secondary,
});

/* ---- files and history ---- */

export const rows = style('arrtemis-movie-rows', {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: t.fontSize.sm,
  tableLayout: 'fixed',
  '& th': {
    height: '28px',
    paddingInline: t.space.sm,
    textAlign: 'start',
    fontSize: t.fontSize.xs,
    fontWeight: 500,
    color: t.color.text.secondary,
    borderBottom: `1px solid ${t.color.border.default}`,
  },
  '& td': {
    height: '40px',
    paddingInline: t.space.sm,
    borderBottom: `1px solid ${t.color.border.subtle}`,
    color: t.color.text.primary,
    fontVariantNumeric: appTokens.numeric.tabular.var,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  '& th:first-child, & td:first-child': { paddingInlineStart: '2px' },
  '& th:last-child, & td:last-child': { paddingInlineEnd: '2px' },
  '& tbody tr': { transition: `background-color ${t.duration.fast}` },
  '& tbody tr:hover': { backgroundColor: t.color.background.subtle },
});

export const numCol = style('arrtemis-movie-num-col', {
  textAlign: 'end',
  '&&': { textAlign: 'end' },
});

export const emptyTab = style('arrtemis-movie-empty-tab', {
  paddingBlock: t.space.xxl,
});

/* ---- edit drawer ---- */

export const form = style('arrtemis-movie-form', {
  display: 'flex',
  flexDirection: 'column',
  gap: t.space.lg,
});

export const formActions = style('arrtemis-movie-form-actions', {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: t.space.sm,
  paddingTop: t.space.sm,
});
