/** Rooms open at once that were created from the same address. */
export const MAX_ROOMS_PER_ADDRESS = 10;

export interface Limit {
  /** Times in a row. */
  burst: number;
  /** Times per second in the long run. */
  perSecond: number;
}

/** A player sends 30 inputs per second. The burst is what a cut of several seconds delivers at once. */
export const MESSAGES: Limit = { burst: 300, perSecond: 60 };

/** Seats taken per address, by entering or coming back. Each one is written in the log and told to the whole room. */
export const ENTRIES: Limit = { burst: 60, perSecond: 1 };

/**
 * Wrong codes per address, of rooms and of villages. With 50 rooms open, finding one by chance takes a day and a half; with
 * 20 000 villages, ten years.
 */
export const WRONG_CODES: Limit = { burst: 10, perSecond: 10 / 60 };

/** Villages that are kept for the first time, per address. Each one takes a whole last night of playing. */
export const NEW_VILLAGES: Limit = { burst: 20, perSecond: 1 / 3600 };

/** Below this many keys it is not worth looking for the ones to forget. */
const FEW_KEYS = 1000;

/** How often each key has done something lately. */
export class RateLimit<K> {
  private readonly used = new Map<K, { amount: number; at: number }>();
  private readonly limit: Limit;
  private readonly now: () => number;
  private pruneAt = FEW_KEYS;

  constructor(limit: Limit, now: () => number) {
    this.limit = limit;
    this.now = now;
  }

  get size(): number {
    return this.used.size;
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
    if (this.used.size < this.pruneAt) return;
    // A key that is back to zero is the same as one never seen. Doubling keeps the cost of looking small.
    for (const old of this.used.keys()) if (this.amount(old) === 0) this.used.delete(old);
    this.pruneAt = Math.max(FEW_KEYS, this.used.size * 2);
  }
}

/** Who is behind an IP address, which may carry a port. In IPv6 one visitor can own a whole /48: only that counts. */
export function addressKey(address: string): string {
  const ip = address.replace(/^\[(.*)\].*$/, '$1');
  const v4 = /((?:\d+\.){3}\d+)(?::\d+)?$/.exec(ip);
  if (v4) return v4[1];
  const [left, right] = ip.split('::').map((side) => side.split(':').filter(Boolean));
  const zeros = right ? Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0') : [];
  return [...left, ...zeros, ...(right ?? [])]
    .slice(0, 3)
    .map((part) => part.toLowerCase().replace(/^0+(?=.)/, ''))
    .join(':');
}
