import { sec } from '../../config.ts';
import type { BossDef } from '../defs.ts';

/** How far its blows on the ground get. The rest of its numbers are only for whoever runs the game: see its mind. */
export const EMBER_BLOWS = {
  slam: 72,
  /** The three that it chains with its heart in the open: each one lands between two of these. */
  chain: [58, 104, 150],
} as const;

/** Nothing goes through its cold crust but fire and the awakened plants. */
const COLD = { armour: 255 } as const;
/** While it recovers from its own blow, the cracks of the crust are open. */
const AJAR = { armour: 20 } as const;
/** Without its crust there is only rock. */
const ROCK = { armour: 3 } as const;
const BARE = { armour: 0, frail: 1.75 } as const;

export const STATES = {
  climb: { ticks: sec(3.3), untouchable: true },
  walk: COLD,
  raise: { ticks: sec(1), ...COLD },
  slam: { ticks: sec(1), ...AJAR },
  gape: { ticks: sec(1), ...COLD },
  bite: { ticks: sec(0.9), ...AJAR },
  /** A flame has got it red hot: it does nothing else until it cools down. */
  glow: { ticks: sec(4), armour: 0 },
  /** A plate comes off. */
  crack: { ticks: sec(1.4), ...COLD },

  /** The rest of the crust falls. */
  shed: { ticks: sec(2), untouchable: true },
  flow: ROCK,
  heave: { ticks: sec(1), ...ROCK },
  pound: { ticks: sec(0.8), ...ROCK },
  /** It nails its fist to the shell, and the lava comes to it. */
  stoke: { ticks: sec(1.4), ...COLD },
  /** It stays there while the ground opens: nothing hides the plants that it goes for. */
  pour: { ticks: sec(2.4), ...ROCK },
  lunge: { ticks: sec(1), ...ROCK },
  gnaw: { ticks: sec(0.8), ...ROCK },

  /** Its chest opens. */
  open: { ticks: sec(2), untouchable: true },
  burn: BARE,
  /** Each one is the warning of a blow, which lands when it ends. */
  first: { ticks: sec(1), ...BARE },
  second: { ticks: sec(0.7), ...BARE },
  third: { ticks: sec(0.7), ...BARE },
  spent: { ticks: sec(2), ...BARE },
  kindle: { ticks: sec(1.2), ...BARE },
  reach: { ticks: sec(1), ...BARE },
  clutch: { ticks: sec(0.8), ...BARE },
} as const;
export const emberColossus: BossDef<keyof typeof STATES> = {
  family: 'boss',
  name: 'El Rescoldo',
  states: STATES,
  takes: 0.8,
  hp: 80,
  toughness: [
    [0.7, 0.95, 0.68, 0.84],
    [1.1, 1, 0.9, 1],
  ],
  armour: 3,
  speed: 22,
  radius: 26,
  tall: 62,
  damage: 24,
  flies: false,
  rooted: true,
};
