const STALL_EVERY_MS = [2000, 6000] as const;
/** The least time TCP waits before it sends a lost packet again. */
const RETRANSMIT_MS = 200;

/** Repeatable randomness: the same command must give the same pictures. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/**
 * One direction of a simulated TCP connection, in game time. A late message holds back the ones behind it, and a lost
 * packet shows as a pause followed by everything at once, because TCP never reorders.
 */
export class Wire {
  /** Null delivers at once. */
  net: { ms: number; jitter: number } | null = null;
  private readonly queue: { due: number; deliver: () => void }[] = [];
  private readonly random: () => number;
  private lastDue = 0;
  private nextStall = 0;

  constructor(seed: number) {
    this.random = seeded(seed);
  }

  private between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  send(now: number, deliver: () => void): void {
    if (!this.net) {
      deliver();
      return;
    }
    const { ms, jitter } = this.net;
    let due = now + this.between(ms - jitter, ms + jitter);
    if (this.nextStall === 0) this.nextStall = now + this.between(...STALL_EVERY_MS);
    else if (now >= this.nextStall) {
      due += RETRANSMIT_MS + 2 * ms;
      this.nextStall = due + this.between(...STALL_EVERY_MS);
    }
    this.lastDue = Math.max(this.lastDue, due);
    this.queue.push({ due: this.lastDue, deliver });
  }

  release(now: number): void {
    while (this.queue.length > 0 && this.queue[0].due <= now) this.queue.shift()!.deliver();
  }
}
