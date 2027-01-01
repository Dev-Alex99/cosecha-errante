import { sec } from '../../config.ts';
import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { COMMON, LOOSE, type Loose } from './states.ts';

/**
 * It goes under the ground, where nothing touches it, swims to whoever it is after, comes up beneath them with a bite and
 * is left dizzy for a while, which is the moment to hit it.
 */
export const BURROW = {
  /** With its prey this close it digs, and under the ground it goes this fast, for these ticks at most. */
  from: 120,
  speed: 85,
  lasts: sec(3),
  /** This close to its prey it comes up. */
  under: 8,
  digs: 10,
  warning: 18,
  radius: 24,
  /** What its bite does to a parasite or a boss. */
  tramples: 30,
  dizzy: sec(1.5),
  rests: sec(2),
} as const;

export const awakenedTurnip: AwakenedDef<'walk' | 'dig' | 'under' | 'rise' | 'snap' | 'dizzy' | Loose> = {
  family: 'awakened',
  name: 'Nabo despierto',
  states: {
    walk: {},
    /** It can still be hit. */
    dig: { ticks: BURROW.digs },
    under: { untouchable: true },
    /** The ground opens where its bite will land. */
    rise: { ticks: BURROW.warning, untouchable: true },
    snap: { ticks: COMMON.strike.ticks },
    dizzy: { ticks: BURROW.dizzy },
    ...LOOSE,
  },
  hp: 70,
  speed: 40,
  radius: 9,
  damage: 16,
  flies: false,
  crop: Crop.Turnip,
};
