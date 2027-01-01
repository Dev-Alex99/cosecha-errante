import { sec } from '../../config.ts';
import type { BossDef, EnemyState, ShotDef } from '../defs.ts';

// Both Queens: the one of the forest and the one that ends the journey. What they do is in minds/queen.ts.

export const QUEEN = {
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
  /** Ticks between one bite at the heart and the next. */
  chews: sec(1),
  /**
   * Ticks between one nest and the next, and how far from her she leaves it. It is more than what a nest takes to open:
   * there is never more than one to break.
   */
  lays: sec(9),
  beside: 36,
  /** Once she has lost her patience, each of her blows grows by one more of itself every so many ticks. */
  rages: sec(30),
} as const;

/** Her thin body has no armour, and awakened plants hurt it more. */
const BARE = { armour: 0, frail: 1.5 } as const;

export const statesOf = (aims: number) =>
  ({
    /** Over the edge: nothing reaches her until she is up. */
    climb: { ticks: sec(3.3), untouchable: true },
    /** Back down, to come up somewhere else. */
    dive: { ticks: sec(1.2), untouchable: true },
    walk: {},
    eat: { ticks: sec(2.4) },
    /** What she has eaten gives her life back. */
    swallow: { ticks: sec(0.7) },
    /** She has dropped it, or lost it: for a moment she does nothing. */
    reel: { ticks: sec(1.2) },
    raise: { ticks: sec(1) },
    slam: { ticks: 12 },
    gape: { ticks: sec(0.8) },
    bite: { ticks: 12 },

    /** She leaves a nest beside her. */
    lay: { ticks: sec(1.6) },
    /** Only the one of the forest: she makes her gown anew, and with it, at the end, comes life. */
    mend: { ticks: sec(2) },
    /** Somebody has hurt her before that, and the new paper comes off. */
    torn: { ticks: sec(1.2) },

    /** Her gown breaks. */
    shed: { ticks: sec(2.2), untouchable: true },
    run: BARE,
    /** Where she will go is already told, and does not change. */
    aim: { ticks: sec(aims), ...BARE },
    charge: BARE,
    /** She hit nobody: her horns are in the ground, and every blow takes more from her. */
    stuck: { ticks: sec(2.4), armour: -4, frail: 2 },
    /** She did, and stops there. */
    skid: { ticks: sec(0.8), ...BARE },
    /** Those of `gape` and `bite`. */
    gnash: { ticks: sec(0.8), ...BARE },
    rend: { ticks: 12, ...BARE },
  }) as const satisfies Record<string, EnemyState>;
export type QueenState = keyof ReturnType<typeof statesOf>;

export interface Reign {
  name: string;
  hp: number;
  damage: number;
  /** The same when she runs into somebody. */
  rams: number;
  /** Life of the beast that each bite at its heart takes. There is one of her for everybody, so it is not shared out. */
  bite: number;
  /** Life of hers that each plant gives back, as a part of all that she has. */
  heals: number;
  /**
   * Ticks after the length of any other night until she only goes for the heart, for good and with stronger and stronger
   * blows: nobody can make the fight longer by feeding her and the beast.
   */
  patience: number;
  /**
   * With each of these parts of her life left she stops: she goes over the edge and comes back somewhere else, or loses her
   * gown, which is the last one. From the first one on she lays nests. No blow takes her past any of them: however much is
   * fired at once, she is not beaten in one go.
   */
  steps: readonly (readonly [part: number, does: 'dive' | 'shed'])[];
  /**
   * While she wears her gown she gives herself back that `part` of her life if people leave her `alone` for that many ticks.
   * To start counting again they have to take from her the part that she `minds`; less than that only makes her wait more.
   * Null: never.
   */
  mends: { part: number; alone: number; minds: number } | null;
  /** Seconds that she warns before she charges. */
  aims: number;
  /** Charges in a row that somebody has to dodge until she gets stuck. */
  chain: number;
  radius: number;
  tall: number;
  toughness?: BossDef['toughness'];
}

/** Where it ends lies on the ground until she sets off. */
export const rush: ShotDef = { predicted: false, stays: true };

export function queen(reign: Reign): BossDef<QueenState> {
  const { name, hp, damage, aims, radius, tall, toughness } = reign;
  return {
    family: 'boss',
    name,
    hp,
    damage,
    states: statesOf(aims),
    takes: 0.4,
    ...(toughness && { toughness }),
    armour: 3,
    speed: 30,
    radius,
    tall,
    flies: false,
    rooted: true,
  };
}
