import { appTokens } from '@arrtemis/theme';
import { designTokens, typestyles } from '@var-ui/core';

export { muted as quiet } from './listStyles.js';

const { style } = typestyles;
const t = designTokens;

/*
 * Shared by the detail surfaces (the movie page, the torrent drawer): small section headings,
 * hairline label/value rows, and compact sub-tables.
 */

export const sectionHeading = style('arrtemis-detail-section-heading', {
  margin: 0,
  marginBottom: t.space.sm,
  fontSize: t.fontSize.xs,
  fontWeight: 500,
  color: t.color.text.secondary,
});

/** Var UI `DescriptionList` (single column, labels at the start), tightened into hairline rows. */
export const details = style('arrtemis-detail-list', {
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

export const mono = style('arrtemis-detail-mono', {
  fontFamily: `${t.fontFamily.mono}`,
  fontSize: '0.875em',
});

export const rows = style('arrtemis-detail-table', {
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

export const numCol = style('arrtemis-detail-num-col', {
  textAlign: 'end',
  '&&': { textAlign: 'end' },
});
