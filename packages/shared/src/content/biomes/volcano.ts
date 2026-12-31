import type { BiomeDef } from '../defs.ts';
import { Boss } from '../ids.ts';

export const volcano: BiomeDef = {
  name: 'Volcán',
  rule: 'las plantas crecen deprisa y maduran de más enseguida',
  boss: Boss.EmberColossus,
  grow: 0.7,
  ripe: 0.5,
};
