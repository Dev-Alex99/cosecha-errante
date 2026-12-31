import type { UpgradeDef } from '../defs.ts';
import { Crop, Upgrade } from '../ids.ts';

/** It hits harder and reaches much further, but waits on the ground for 0.7 s before it bursts: it is a trap. */
export const wickPumpkin: UpgradeDef = {
  name: 'Calabaza de mecha',
  family: 'weapon',
  crop: Crop.Pumpkin,
  crafted: 1,
  against: Upgrade.HeavyPulp,
  stats: { bombRadius: 1.4, bombDamage: 1.5, wick: 21 },
};
