import { typestyles } from '@var-ui/core';

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  status: { ok: string; missing: string; queued: string; unmonitored: string; error: string };
}

/**
 * Raw hex values for both modes. The design themes are built from these, and the contrast
 * test checks them, so the numbers here are the single source of truth.
 *
 * Dark: a near-black canvas with a slight blue cast; each surface steps up ~2% in lightness.
 * Light: an off-white canvas with surfaces stepping up to white. Borders are hairlines (~1.2:1).
 * Accent: one calm, desaturated indigo, used for focus, selection and primary actions only.
 */
export const palette: { dark: ThemeColors; light: ThemeColors } = {
  dark: {
    bg: '#0c0d10',
    surface: '#121317',
    surfaceRaised: '#18191e',
    border: '#24262c',
    text: '#e8e9ec',
    textMuted: '#8e929b',
    accent: '#8b91e6',
    status: {
      ok: '#4cb782',
      missing: '#e0a340',
      queued: '#5c9cf0',
      unmonitored: '#6e737d',
      error: '#ec5b60',
    },
  },
  light: {
    bg: '#f7f7f8',
    surface: '#fdfdfd',
    surfaceRaised: '#ffffff',
    border: '#e3e4e8',
    text: '#16171b',
    textMuted: '#5f636c',
    accent: '#5058c8',
    status: {
      ok: '#1d8550',
      missing: '#b2670a',
      queued: '#2b6ed3',
      unmonitored: '#7d828c',
      error: '#cf2f37',
    },
  },
};

/** Inter when the user has it installed, otherwise the platform UI face. No webfont download. */
export const fontStacks = {
  sans: '"Inter", "Inter Variable", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  mono: '"JetBrains Mono", "SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
} as const;

/** Compact UI type scale: 13px body, the way dense tools (Linear, Zed) set it. */
export const typeScale = {
  xs: '0.6875rem', // 11
  sm: '0.75rem', // 12
  md: '0.8125rem', // 13
  lg: '0.9375rem', // 15
  xl: '1.125rem', // 18
  xxl: '1.375rem', // 22
  xxxl: '1.75rem', // 28
} as const;

/**
 * App-level tokens that Var UI has no slot for. Mode-invariant, so they live on `:root`.
 * Use `appTokens.numeric.tabular` as a `fontVariantNumeric` value for sizes, counts and times.
 */
export const appTokens = typestyles.tokens.create('arrtemis', {
  numeric: { tabular: 'tabular-nums', proportional: 'proportional-nums' },
  tracking: { tight: '-0.011em', wordmark: '-0.02em' },
});
