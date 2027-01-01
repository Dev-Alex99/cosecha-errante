import { sec } from '../../config.ts';
import type { CropDef } from '../defs.ts';
import { Awakened } from '../ids.ts';

export const CHILI_CONE = { range: 80, halfAngle: 0.5, damage: 20, burnTicks: sec(2), burnPerSec: 9 } as const;
/**
 * Of slow fire: every so many ticks whoever burns sets on fire those that are that near, and for how long before it goes
 * out everybody sees it fade.
 */
export const SLOW_FIRE = { every: 5, reach: 4, fades: sec(2) } as const;

export const chili: CropDef = {
  name: 'Chile',
  weapon: 'Llamarada',
  reach: { range: CHILI_CONE.range, lands: false },
  grow: sec(26),
  ripe: sec(15),
  restless: sec(6),
  yield: 2,
  food: 4,
  effect: { haste: sec(4) },
  eaten: { runs: sec(4) },
  start: 3,
  looted: true,
  awakened: Awakened.Chili,
};
