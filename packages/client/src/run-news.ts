import type { RunState } from '@ce/shared';
import { onlyKnownRun } from './known.ts';
import { happened } from './render/moment.ts';

/** What the server says of the run, until the screen gets to the moment of the snapshot that it came with. */
export class RunNews {
  /** With the tick of that snapshot, which arrives right after. */
  private waiting: { tick: number; run: RunState }[] = [];
  /** How many upgrades each player had. */
  private taken = new Map<number, number>();

  clear(): void {
    this.waiting = [];
    this.taken.clear();
  }

  add(run: RunState): void {
    this.waiting.push({ tick: Infinity, run });
  }

  /** Another game starts from the first tick: nothing of the one before is left waiting for its own. */
  date(tick: number): void {
    for (const one of this.waiting) one.tick = Math.min(one.tick, tick);
  }

  /** The next one whose moment has come. */
  next(now: number): RunState | undefined {
    return this.waiting.length > 0 && happened(this.waiting[0].tick, now) ? this.waiting.shift()!.run : undefined;
  }

  /** Who has taken an upgrade since the last one that was seen. Whoever has just come in brings those of before. */
  takers(run: RunState): number[] {
    const before = this.taken;
    this.taken = new Map(onlyKnownRun(run).players.map(({ id, upgrades }) => [id, upgrades.length]));
    return [...this.taken].filter(([id, count]) => count > (before.get(id) ?? count)).map(([id]) => id);
  }
}
