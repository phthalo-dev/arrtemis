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
  return `${i < 2 ? Math.round(v) : v.toFixed(1)} ${UNITS[i]}`;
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
  const steps: [number, Unit][] = [
    [60, 'second'],
    [3600, 'minute'],
    [86_400, 'hour'],
    [7 * 86_400, 'day'],
    [30 * 86_400, 'week'],
    [365 * 86_400, 'month'],
    [Infinity, 'year'],
  ];
  const sizes = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86_400,
    week: 604_800,
    month: 2_592_000,
    year: 31_536_000,
  };
  const unit = steps.find(([limit]) => abs < limit)![1];
  return rtf.format(Math.round(diff / sizes[unit]), unit);
}
