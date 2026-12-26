/**
 * Rules for the queue of inputs of each player, to try them against the one of the game with `pnpm medir red`.
 * To test an idea, add it here; to adopt it, write it in GameHost.
 */
export interface Seat {
  /** Inputs waiting, before this tick takes any. */
  readonly queued: number;
  /** Inputs this player may still apply. Each tick adds `earn`, up to `bank`. */
  budget: number;
}

export interface QueueRule {
  bank: number;
  earn: number;
  /** One for each player, so that it can remember. Returns how many inputs to apply in this tick. */
  create: () => (seat: Seat, tick: number) => number;
}

/** What GameHost does today. */
export const GAME_RULE = 'juego';

export const RULES: Record<string, QueueRule> = {
  /** Until #12: the delay of a cut never went away. */
  'antes de #12': { bank: 6, earn: 1, create: () => (seat) => (seat.queued > 3 ? 2 : 1) },

  /** Proposed by the audit: it empties the queue that absorbs the jitter, and the others see the player stutter. */
  'vaciar siempre': {
    bank: 6,
    earn: 1,
    create: () => {
      let low = Infinity;
      return (seat, tick) => {
        low = Math.min(low, seat.queued);
        if (tick % 15 === 0) {
          if (low >= 2) seat.budget++;
          low = Infinity;
        }
        return seat.budget >= 2 && seat.queued > 1 ? 2 : 1;
      };
    },
  },
};
