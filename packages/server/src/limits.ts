/** Rooms open at once that were created from the same address. */
export const MAX_ROOMS_PER_ADDRESS = 10;

/** A player sends 30 inputs per second. The burst is what a cut of several seconds delivers at once. */
export const MESSAGES = { burst: 300, perSecond: 60 };

/** Wrong room codes per address. With 50 rooms open, finding one by chance takes a day and a half. */
export const WRONG_CODES = { burst: 10, perSecond: 10 / 60 };

/** How often each key may do something: `burst` times in a row and `perSecond` in the long run. */
export class RateLimit<K> {
  private readonly used = new Map<K, { amount: number; at: number }>();
  private readonly limit: { burst: number; perSecond: number };
  private readonly now: () => number;

  constructor(limit: { burst: number; perSecond: number }, now: () => number) {
    this.limit = limit;
    this.now = now;
  }

  private amount(key: K): number {
    const entry = this.used.get(key);
    return entry ? Math.max(0, entry.amount - ((this.now() - entry.at) / 1000) * this.limit.perSecond) : 0;
  }

  reached(key: K): boolean {
    return this.amount(key) + 1 > this.limit.burst;
  }

  spend(key: K): void {
    this.used.set(key, { amount: this.amount(key) + 1, at: this.now() });
  }

  /** Forgets the keys that are back to zero, so that memory does not grow with every visitor. */
  prune(): void {
    for (const key of this.used.keys()) if (this.amount(key) === 0) this.used.delete(key);
  }
}

/** Who is behind an IP address. In IPv6 a single visitor owns a whole /64, so only that part counts. */
export function addressKey(ip: string): string {
  const v4 = /(?:\d+\.){3}\d+$/.exec(ip);
  if (v4) return v4[0];
  const [left, right] = ip.split('::').map((side) => side.split(':').filter(Boolean));
  const zeros = right ? Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0') : [];
  return [...left, ...zeros, ...(right ?? [])].slice(0, 4).join(':');
}
