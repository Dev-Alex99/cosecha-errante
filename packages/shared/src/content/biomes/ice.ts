import type { BiomeDef } from '../defs.ts';
import { Boss } from '../ids.ts';

export const ice: BiomeDef = {
  name: 'Tierras heladas',
  rule: 'las plantas crecen despacio y aguantan mucho maduras',
  boss: Boss.WhiteHunger,
  grow: 1.15,
  ripe: 2,
};
