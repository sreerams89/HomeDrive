interface Bucket {
  failures: number[];
  lockedUntil: number;
}

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private lastSweep = Date.now();

  constructor(
    private readonly maxFailures: number,
    private readonly windowMs: number,
    private readonly lockMs: number,
  ) {}

  private sweep(now: number): void {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      const recent = bucket.failures.filter((t) => now - t < this.windowMs);
      if (recent.length === 0 && bucket.lockedUntil < now) this.buckets.delete(key);
    }
  }

  /** Seconds the caller must wait, or 0 when allowed. */
  retryAfter(key: string, now = Date.now()): number {
    this.sweep(now);
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.lockedUntil <= now) return 0;
    return Math.ceil((bucket.lockedUntil - now) / 1000);
  }

  fail(key: string, now = Date.now()): void {
    const bucket = this.buckets.get(key) ?? { failures: [], lockedUntil: 0 };
    bucket.failures = bucket.failures.filter((t) => now - t < this.windowMs);
    bucket.failures.push(now);
    if (bucket.failures.length >= this.maxFailures) {
      bucket.lockedUntil = now + this.lockMs;
      bucket.failures = [];
    }
    this.buckets.set(key, bucket);
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

const g = globalThis as unknown as { __hdLimiters?: Record<string, RateLimiter> };
g.__hdLimiters ??= {
  loginIp: new RateLimiter(40, 15 * 60_000, 10 * 60_000),
  loginUser: new RateLimiter(8, 15 * 60_000, 15 * 60_000),
  recoveryIp: new RateLimiter(10, 60 * 60_000, 30 * 60_000),
  recoveryUser: new RateLimiter(5, 60 * 60_000, 30 * 60_000),
  setup: new RateLimiter(10, 15 * 60_000, 15 * 60_000),
  sensitive: new RateLimiter(10, 15 * 60_000, 10 * 60_000),
};
export const limiters = g.__hdLimiters;
