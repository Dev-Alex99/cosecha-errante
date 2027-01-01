import type { UpgradeDef } from '../defs.ts';

/**
 * Stones that hit harder, for whoever keeps the crops for the beast: between one unit fired and the next, two and a
 * half times as long. With three, a team of four lost with it more than chance explains. The stones leave more slowly too:
 * without that, nobody who lived off them paid anything, and the same team won too much.
 */
export const oakSling: UpgradeDef = {
  name: 'Honda de roble',
  family: 'weapon',
  crafted: 1,
  stats: { stoneDamage: 1.4, useCooldown: 2.5, fireCooldown: 1.25 },
};
