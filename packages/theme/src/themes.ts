import { buildToneFace, defaultTheme } from '@var-ui/core';
import { fontStacks, palette, typeScale, type ThemeColors } from './tokens.js';

export const themeNames = { dark: 'arrtemis-dark', light: 'arrtemis-light' } as const;

/** Filled-accent backgrounds (primary buttons). Deeper than `accent` so white text reads at ≥4.5:1. */
const accentSolid = { dark: '#5960c8', light: '#5058c8' } as const;

function themeTokens(p: ThemeColors, mode: 'dark' | 'light') {
  const mix = (a: string, b: string, pct: number) => `color-mix(in oklab, ${a}, ${b} ${pct}%)`;
  const tone = (fg: string, bg: string) => buildToneFace({ foreground: fg, background: bg });
  return {
    fontFamily: { body: fontStacks.sans, display: fontStacks.sans, mono: fontStacks.mono },
    fontSize: typeScale,
    letterSpacing: { tight: '-0.011em' },
    radius: { sm: '0.25rem', md: '0.3125rem', lg: '0.5rem', xl: '0.625rem' },
    // Hairlines carry structure; shadows are reserved for things that float (menus, dialogs).
    shadow: { xs: 'none', sm: 'none' },
    color: {
      background: {
        app: p.bg,
        surface: p.surface,
        subtle: p.surfaceRaised,
        elevated: p.surfaceRaised,
        secondary: mix(p.surfaceRaised, p.text, 6),
        tertiary: mix(p.surfaceRaised, p.text, 10),
        code: p.surfaceRaised,
        codeHeader: p.surfaceRaised,
      },
      text: { primary: p.text, secondary: p.textMuted },
      border: {
        default: p.border,
        subtle: mix(p.border, p.surface, 40),
        strong: mix(p.border, p.text, 14),
      },
      link: { default: p.accent, hover: mix(p.accent, p.text, 25) },
      tone: {
        accent: tone(p.accent, accentSolid[mode]),
        success: tone(p.status.ok, p.status.ok),
        warning: tone(p.status.missing, p.status.missing),
        danger: tone(p.status.error, p.status.error),
        info: tone(p.status.queued, p.status.queued),
      },
    },
  };
}

/**
 * Each theme forks Var UI's default theme (Var UI's `createDesignTheme` under the hood): a
 * fork's class carries the full token set, so only the values that differ are listed here. The
 * `status` namespace is ours: `--var-ui-status-*`, switched with the theme class.
 */
function forkTheme(name: string, p: ThemeColors, mode: 'dark' | 'light') {
  return defaultTheme.override({
    name,
    tokens: themeTokens(p, mode),
    extend: { status: { ...p.status } },
  });
}

export const arrtemisDark = forkTheme(themeNames.dark, palette.dark, 'dark');
export const arrtemisLight = forkTheme(themeNames.light, palette.light, 'light');
