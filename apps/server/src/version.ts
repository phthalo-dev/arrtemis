/** Parses `v5.0.2` / `5.14.0.9383` into its first three numeric parts, or undefined if unparseable. */
export function parseVersion(raw: string): [number, number, number] | undefined {
  const parts = raw.trim().replace(/^v/i, '').split('.');
  if (parts.length === 0 || parts[0] === '') return undefined;
  const nums: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return undefined;
    nums.push(Number(p));
  }
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

/** Numeric compare on the first three parts; undefined if either side is unparseable. */
export function compareVersions(a: string, b: string): number | undefined {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return undefined;
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
