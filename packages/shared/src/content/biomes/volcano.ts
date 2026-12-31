import type { BiomeDef } from '../defs.ts';

export const volcano: BiomeDef = {
  name: 'Volcán',
  rule: 'las plantas crecen deprisa y maduran de más enseguida',
  boss: null,
  grow: 0.7,
  ripe: 0.5,
};
