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

export interface Net {
  /** Delay of each message, in each direction. */
  ms: number;
  jitter: number;
  /** Chance that a message gets lost and has to be sent again. Without it, there is a pause every few seconds. */
  loss?: number;
  /** Times between which nothing gets through. */
  cuts?: readonly (readonly [from: number, to: number])[];
}

/**
 * One direction of a simulated TCP connection, in game time. A late message holds back the ones behind it, and a lost
 * packet shows as a pause followed by everything at once, because TCP never reorders.
 */
export class Wire {
  /** Null delivers at once. */
  net: Net | null = null;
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
    const { ms, jitter, loss, cuts = [] } = this.net;
    let due = now + this.between(ms - jitter, ms + jitter);
    for (const [from, to] of cuts) if (now >= from && now < to) due = Math.max(due, to + ms);
    if (loss !== undefined) {
      // Three packets behind it have to arrive before TCP notices: 100 ms at 30 a second.
      if (this.random() < loss) due += 2 * (ms - jitter) + 100;
    } else if (this.nextStall === 0) this.nextStall = now + this.between(...STALL_EVERY_MS);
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
