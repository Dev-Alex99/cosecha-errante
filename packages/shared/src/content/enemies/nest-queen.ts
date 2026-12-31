import { sec } from '../../config.ts';
import type { BossDef } from '../defs.ts';

export const QUEEN = {
  /** Life of hers that each plant gives back, as a part of all that she has. */
  heals: 0.08,
  /** Any blow stronger than this, armour already taken, makes her drop what she is eating: every crop, and no stone. */
  grip: 5,
  /** She eats from behind the plant, so that nobody loses sight of it: how far, and how exact she is. */
  behind: 10,
  reach: 3,
  /** What a plant more in a bed is worth, in pixels of a longer walk. */
  lure: 160,
  /** With somebody this close she warns and strikes the ground around her, as far as `slam`. */
  near: 52,
  slam: 66,
  /** Life that it takes from an awakened plant. */
  crushes: 45,
  /**
   * With these parts of her life left she goes over the edge and comes back somewhere else. No blow takes her past them:
   * however much is fired at once, she is not beaten in one go.
   */
  hides: [0.75, 0.5, 0.25],
  /**
   * Life of the beast that each bite at its heart takes, and ticks between one and the next. There is one of her for
   * everybody, so it is not shared out.
   */
  bite: 10,
  chews: sec(1),
  /** After the length of any other night, each of her blows grows by one more of itself every so many ticks. */
  rages: sec(30),
} as const;

/** Ticks of what she ends by doing something. */
export const EAT = sec(2.4);
export const RAISE = sec(1);
export const GAPE = sec(0.8);
export const DIVE = sec(1.2);

type State = 'dive' | 'climb' | 'walk' | 'eat' | 'swallow' | 'reel' | 'raise' | 'slam' | 'gape' | 'bite';

/** The states that last a while and lead to walking again. */
export const PAUSES: Partial<Record<State, number>> = {
  climb: sec(3.3),
  swallow: sec(0.7),
  reel: sec(1.2),
  slam: 12,
  bite: 12,
};

export const nestQueen: BossDef<State> = {
  family: 'boss',
  name: 'Reina del nido',
  states: {
    /** Over the edge: nothing reaches her until she is up. */
    climb: { ticks: PAUSES.climb, untouchable: true },
    /** Back down, to come up somewhere else. */
    dive: { ticks: DIVE, untouchable: true },
    walk: {},
    eat: { ticks: EAT },
    /** What she has eaten gives her life back. */
    swallow: { ticks: PAUSES.swallow },
    /** She has dropped it, or lost it: for a moment she does nothing. */
    reel: { ticks: PAUSES.reel },
    raise: { ticks: RAISE },
    slam: { ticks: PAUSES.slam },
    gape: { ticks: GAPE },
    bite: { ticks: PAUSES.bite },
  },
  takes: 0.4,
  hp: 20,
  armour: 3,
  speed: 30,
  radius: 22,
  tall: 52,
  damage: 28,
  flies: false,
  rooted: true,
};
