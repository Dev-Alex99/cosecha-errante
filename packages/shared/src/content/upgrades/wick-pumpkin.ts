import type { UpgradeDef } from '../defs.ts';
import { Crop, Upgrade } from '../ids.ts';

/** It reaches much further and hits a little harder, but waits on the ground for 0.7 s before it bursts: it is a trap. */
export const wickPumpkin: UpgradeDef = {
  name: 'Calabaza de mecha',
  family: 'weapon',
  crop: Crop.Pumpkin,
  crafted: 1,
  against: Upgrade.HeavyPulp,
  stats: { bombRadius: 1.4, bombDamage: 8 / 7, wick: 21 },
};
