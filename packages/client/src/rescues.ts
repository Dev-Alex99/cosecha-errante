import type { GameEvent, PlotView } from '@ce/shared';
import type { Act } from './entities/card.ts';
import { rescueOf } from './entities/waking.ts';

interface Rescue {
  /** Of the input in which this player pulled the plant out. */
  seq: number;
  act: Act;
  e: GameEvent;
}

/**
 * The plants that this player has pulled out right before they woke up. The harvest does not wait for the server, but what
 * celebrates it does: with a slow network the plant may already be awake when the news of the key get there.
 */
export class Rescues {
  /** Those that the last news have confirmed. */
  happened: readonly Rescue[] = [];
  private waiting: Rescue[] = [];

  /**
   * What is seen of an event besides what is seen of any other of its kind. `plots`: as they were right before it; `seq`: the
   * input it comes from, if nobody knows yet whether the server agrees. Then it waits for `settle`.
   */
  see(plots: readonly PlotView[], e: GameEvent, seq?: number): Act | null {
    const act = rescueOf(plots, e);
    if (!act || seq === undefined) return act;
    this.waiting.push({ seq, act, e });
    return null;
  }

  forget(): void {
    this.happened = this.waiting = [];
  }

  /**
   * With each piece of news. `ack`: the last input that the server has read; `undone`: those that did nothing; `missing`:
   * what was shown and did not happen, which may be one plant of the many that came out with the same key.
   */
  settle(ack: number, undone: readonly number[], missing: readonly GameEvent[]): void {
    this.happened = this.waiting.filter(({ seq, e }) => seq <= ack && !undone.includes(seq) && !missing.includes(e));
    this.waiting = this.waiting.filter(({ seq }) => seq > ack);
  }
}
