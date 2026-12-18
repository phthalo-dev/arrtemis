/**
 * Display formatters. Invalid input (NaN, negative, non-finite) renders as an em dash.
 * Sizes use base 1000 (kB, MB, GB, TB): bytes and kB have no decimals, larger units one.
 */
const DASH = '—';
const UNITS = ['B', 'kB', 'MB', 'GB', 'TB'] as const;

const invalid = (n: number) => !Number.isFinite(n) || n < 0;

export function formatBytes(n: number): string {
  if (invalid(n)) return DASH;
  let i = 0;
  let v = n;
  while (v >= 1000 && i < UNITS.length - 1) {
    v /= 1000;
    i++;
  }
  // Rounding can reach 1000 (999_999 B); roll over to the next unit.
  let text = i < 2 ? String(Math.round(v)) : v.toFixed(1);
  if (Number(text) >= 1000 && i < UNITS.length - 1) {
    i++;
    text = (Number(text) / 1000).toFixed(1);
  }
  return `${text} ${UNITS[i]}`;
}

/** Bytes per second; zero means idle and renders as a dash. */
export function formatSpeed(bps: number): string {
  if (invalid(bps) || bps === 0) return DASH;
  return `${formatBytes(bps)}/s`;
}

/** Seconds as the two largest non-zero units (`20m`, `3h 5m`). qBittorrent's 8640000 means never. */
export function formatEta(seconds: number): string {
  if (invalid(seconds)) return DASH;
  if (seconds >= 8_640_000) return '∞';
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const parts: [number, string][] = d
    ? [
        [d, 'd'],
        [h, 'h'],
      ]
    : h
      ? [
          [h, 'h'],
          [m, 'm'],
        ]
      : m
        ? [[m, 'm']]
        : [[s, 's']];
  return parts
    .filter(([v], i) => v > 0 || i === 0)
    .map(([v, u]) => `${v}${u}`)
    .join(' ');
}

export function formatRuntime(min: number): string {
  if (invalid(min) || min === 0) return DASH;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** `in 3 days`, `2 weeks ago`, `yesterday`. Buckets: seconds, minutes, hours, days, weeks, months, years. */
export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return DASH;
  const diff = (t - now.getTime()) / 1000;
  const abs = Math.abs(diff);
  type Unit = 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
  // [unit, seconds per unit, rounded count at which the next unit takes over]
  const steps: [Unit, number, number][] = [
    ['second', 1, 60],
    ['minute', 60, 60],
    ['hour', 3600, 24],
    ['day', 86_400, 7],
    ['week', 604_800, 5],
    ['month', 2_592_000, 12],
    ['year', 31_536_000, Infinity],
  ];
  const [unit, size] = steps.find(([, size, max]) => Math.round(abs / size) < max)!;
  return rtf.format(Math.round(diff / size), unit);
}
