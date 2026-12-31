import { sec } from '../../config.ts';
import type { BossDef } from '../defs.ts';
import { FROST } from './hunger-ice.ts';

/** How far its blows on the ground get. The rest of its numbers are only for whoever runs the game: see its mind. */
export const HUNGER_BLOWS = { slam: 66 } as const;

/** Nothing finds it in the snow but fire, the light of a lantern and the awakened plants, which smell it. */
const HIDDEN = { armour: 255 } as const;
/** Out of the snow before its time, or with its breath cut short. */
const BARE = { armour: 0, frail: 1.5 } as const;

export const STATES = {
  climb: { ticks: sec(3.3), untouchable: true },
  walk: {},
  /** It breathes in, and the ground of the beds that it looks at whitens. */
  inhale: { ticks: FROST.warns },
  exhale: { ticks: sec(0.9) },
  /** Its breath has been cut short. */
  choke: { ticks: sec(1.5), ...BARE },
  rear: { ticks: sec(1) },
  stomp: { ticks: sec(0.8) },
  gape: { ticks: sec(1) },
  bite: { ticks: sec(0.8) },
  /** Some of its ice breaks off, and it shuts itself in the rest: a moment to pick up what falls and to look after the farm. */
  crack: { ticks: sec(3), untouchable: true },

  /** The wind takes it. */
  scatter: { ticks: sec(2), untouchable: true },
  stalk: HIDDEN,
  /** Its eyes and its antlers come out of the snow: each one is the warning of a blow. */
  loom: { ticks: sec(1.1) },
  rake: { ticks: sec(0.8) },
  lurk: { ticks: sec(1.1) },
  snap: { ticks: sec(0.8) },
  /** Something has found it: it does nothing until it is snow again. */
  bared: { ticks: sec(3.4), ...BARE },
  fade: { ticks: sec(0.7) },

  /** The same with the snow that it is made of now: it howls, and the storm grows. */
  gust: { ticks: sec(3), untouchable: true },

  /** The storm is over, and only hunger is left of it. */
  hollow: { ticks: sec(2), untouchable: true },
  starve: {},
  /** It breathes in what there is in the store, and the ground of a bed whitens too: the same blow calls both off. */
  crave: { ticks: FROST.warns },
  gorge: { ticks: sec(1) },
  retch: { ticks: sec(1.8), ...BARE },
  lash: { ticks: sec(1) },
  crash: { ticks: sec(0.8) },
  maw: { ticks: sec(0.9) },
  gnash: { ticks: sec(0.8) },
} as const;
type State = keyof typeof STATES;
export const whiteHunger: BossDef<State> = {
  family: 'boss',
  name: 'El Hambre Blanca',
  states: STATES,
  takes: 0.8,
  hp: 50,
  toughness: [
    [2.3, 1.55, 1.1, 1.36],
    [1, 0.75, 0.95, 1],
  ],
  armour: 3,
  speed: 30,
  radius: 22,
  tall: 56,
  damage: 24,
  flies: false,
  rooted: true,
};
