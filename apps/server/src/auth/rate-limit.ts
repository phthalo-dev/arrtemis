export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;
const SWEEP_THRESHOLD = 1000;

/**
 * In-memory sliding-window limiter for failed login attempts, keyed by client IP.
 * Each IP keeps at most MAX_FAILURES timestamps, and idle IPs are swept once the map grows.
 */
export class LoginRateLimiter {
  private readonly failures = new Map<string, number[]>();

  private recent(ip: string, now: number): number[] {
    const kept = (this.failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
    if (kept.length) this.failures.set(ip, kept);
    else this.failures.delete(ip);
    return kept;
  }

  isBlocked(ip: string, now: number): boolean {
    return this.recent(ip, now).length >= MAX_FAILURES;
  }

  /** Milliseconds until the oldest failure in the window expires. */
  retryAfterMs(ip: string, now: number): number {
    const oldest = this.recent(ip, now)[0];
    return oldest === undefined ? 0 : Math.max(0, WINDOW_MS - (now - oldest));
  }

  /**
   * Atomically checks the limit and, if not blocked, records an attempt as a failure.
   * Returns false (nothing recorded) when the IP is already blocked. Callers clear on success.
   */
  tryReserve(ip: string, now: number): boolean {
    if (this.isBlocked(ip, now)) return false;
    this.recordFailure(ip, now);
    return true;
  }

  recordFailure(ip: string, now: number): void {
    if (this.failures.size >= SWEEP_THRESHOLD) this.sweep(now);
    const list = this.recent(ip, now);
    list.push(now);
    this.failures.set(ip, list.slice(-MAX_FAILURES));
  }

  clear(ip: string): void {
    this.failures.delete(ip);
  }

  get size(): number {
    return this.failures.size;
  }

  private sweep(now: number): void {
    for (const ip of [...this.failures.keys()]) this.recent(ip, now);
  }
}
