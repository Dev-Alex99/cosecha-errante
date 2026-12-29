import type { UpgradeDef } from '../defs.ts';

/** From 11 to 12 for each grain: more than the armour of a nest, so corn opens them too. */
export const hardGrain: UpgradeDef = { name: 'Grano duro', stats: { kernelDamage: 1.1 } };
