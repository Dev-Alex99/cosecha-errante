import type { UpgradeDef } from '../defs.ts';
import { Upgrade } from '../ids.ts';

/** What a plant that is `wild` gives on top if it is pulled out restless, and times how much life it has if it wakes up. */
export const WILD = { more: 2, life: 1.5 } as const;

/** Of the plants they water: worth more to whoever dares to wait, and worse for all if nobody gets there in time. */
export const wildSeed: UpgradeDef = {
  name: 'Semilla brava',
  family: 'farm',
  crafted: 1,
  against: Upgrade.GoodHand,
  stats: { wild: 2 },
};
