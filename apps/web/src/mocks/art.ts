/** Generated placeholder art for mock movies: no external hosts, small enough to inline anywhere. */

const NS = 'http://www.w3.org/2000/svg';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const hueOf = (id = 0): number => (id * 137.508) % 360;

/** Greedy word wrap into at most `maxLines` lines, ellipsising what doesn't fit. */
function wrap(title: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of title.split(/\s+/).filter(Boolean)) {
    const w = word.length > width ? word.slice(0, width - 1) + '…' : word;
    if (cur && cur.length + 1 + w.length > width) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1]!.replace(/.{0,2}$/, '') + '…';
    return kept;
  }
  return lines;
}

interface ArtInput {
  id?: number;
  title?: string | null;
}

function shapes(id: number, w: number, h: number, hue: number): string {
  const a = (id * 53) % 100;
  const b = (id * 29) % 100;
  const c = (id * 71) % 100;
  return (
    `<circle cx="${(a / 100) * w}" cy="${h * 0.3}" r="${h * 0.18}" fill="hsl(${(hue + 40) % 360} 70% 70%)" opacity=".35"/>` +
    `<rect x="${(b / 100) * w * 0.5}" y="${h * 0.55}" width="${w * 0.6}" height="${h * 0.12}" fill="hsl(${(hue + 200) % 360} 60% 20%)" opacity=".4" transform="rotate(-12 ${w / 2} ${h * 0.6})"/>` +
    `<polygon points="${(c / 100) * w},${h} ${w},${h} ${w},${h * 0.6}" fill="hsl(${hue} 60% 15%)" opacity=".5"/>`
  );
}

function frame(w: number, h: number, rawId: number | undefined, inner: string): string {
  const id = rawId ?? 0;
  const hue = hueOf(id);
  return (
    `<svg xmlns="${NS}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue.toFixed(0)} 55% 38%)"/>` +
    `<stop offset="1" stop-color="hsl(${((hue + 60) % 360).toFixed(0)} 60% 14%)"/></linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="url(#g)"/>` +
    shapes(id, w, h, hue) +
    inner +
    `</svg>`
  );
}

/** 2:3 poster with the title set in it. */
export function posterSvg(movie: ArtInput): string {
  const lines = wrap(movie.title ?? '', 14, 4);
  const text = lines
    .map((l, i) => `<tspan x="100" dy="${i === 0 ? 0 : 24}">${esc(l)}</tspan>`)
    .join('');
  return frame(
    200,
    300,
    movie.id,
    `<text x="100" y="${200 - (lines.length - 1) * 12}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="20" fill="#fff" style="paint-order:stroke" stroke="#0006" stroke-width="3">${text}</text>`,
  );
}

/** 16:9 backdrop. */
export function fanartSvg(movie: ArtInput): string {
  return frame(320, 180, movie.id, '');
}

/** Shown for ids with no generated art. */
export const missingArtSvg = (): string => frame(200, 300, 0, '');
