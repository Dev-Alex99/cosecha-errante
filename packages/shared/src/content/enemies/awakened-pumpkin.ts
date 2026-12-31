import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { COMMON, LOOSE, type Loose } from './states.ts';

export const SLAM_RADIUS = 46;
/** Ticks from when it raises its fists until they land. */
export const WARNING = 24;

export const awakenedPumpkin: AwakenedDef<'walk' | 'raise' | 'slam' | Loose> = {
  family: 'awakened',
  name: 'Calabaza despierta',
  /** Like the blow of the others, but it warns for longer. */
  states: { walk: {}, raise: { ticks: WARNING }, slam: COMMON.strike, ...LOOSE },
  hp: 130,
  speed: 32,
  radius: 12,
  damage: 26,
  flies: false,
  crop: Crop.Pumpkin,
};
