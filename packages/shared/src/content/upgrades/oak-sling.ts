import type { UpgradeDef } from '../defs.ts';

/**
 * Stones that hit harder, for whoever keeps the crops for the beast: between one unit fired and the next, three times as
 * long. The stones leave more slowly too. Without that, nobody who lived off them paid anything, and a team of four won with
 * it more than chance explains.
 */
export const oakSling: UpgradeDef = {
  name: 'Honda de roble',
  family: 'weapon',
  crafted: 1,
  stats: { stoneDamage: 1.4, useCooldown: 3, fireCooldown: 1.25 },
};
