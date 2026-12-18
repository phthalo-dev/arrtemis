import { describe, expect, it } from 'vitest';
import { posterSvg } from '../art.js';
import { generateLibrary } from './library.js';

describe('generateLibrary', () => {
  const lib = generateLibrary(42);

  it('is deterministic', () => {
    expect(generateLibrary(42)).toEqual(lib);
    expect(generateLibrary(43)).not.toEqual(lib);
  });

  it('has 300 movies with unique ids', () => {
    expect(lib).toHaveLength(300);
    expect(new Set(lib.map((m) => m.id)).size).toBe(300);
  });

  it('has the expected mix', () => {
    const share = (f: (m: (typeof lib)[number]) => boolean) => lib.filter(f).length / lib.length;
    expect(share((m) => m.monitored === false)).toBeCloseTo(0.1, 1);
    expect(share((m) => m.hasFile === true)).toBeGreaterThan(0.6);
    expect(share((m) => m.hasFile === true)).toBeLessThan(0.8);
    expect(share((m) => m.monitored === true && m.hasFile === false)).toBeGreaterThan(0.15);
    expect(share((m) => m.statistics?.movieFileCount === 0 && m.monitored === true)).toBeLessThan(
      0.3,
    );
  });

  it('includes degenerate cases', () => {
    expect(lib.some((m) => (m.images ?? []).length === 0)).toBe(true);
    expect(lib.some((m) => !m.overview)).toBe(true);
    expect(lib.some((m) => (m.title ?? '').length >= 120)).toBe(true);
    expect(lib.some((m) => /[぀-ヿ一-鿿]/.test(m.title ?? ''))).toBe(true);
    expect(lib.some((m) => m.title === 'Æon: Ω & "Quotes"')).toBe(true);
  });

  it('downloaded movies have non-empty files', () => {
    for (const m of lib.filter((x) => x.hasFile)) expect(m.movieFile?.size).toBeGreaterThan(0);
  });

  it('uses relative image urls only', () => {
    for (const m of lib) for (const i of m.images ?? []) expect(i.url).toMatch(/^\/MediaCover\//);
  });
});

describe('posterSvg', () => {
  it('is valid-looking, escaped, offline SVG', () => {
    const svg = posterSvg({ id: 7, title: 'Æon: Ω & "Quotes" <b>' });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
    expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(svg).toContain('&amp;');
    expect(svg).not.toContain('<b>');
    expect(svg.length).toBeLessThan(2200);
  });
});
