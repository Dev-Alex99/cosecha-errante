import type { UpgradeDef } from '../defs.ts';

/** What a crop does to the beast, three times as much, and then it feeds less. Corn, which only feeds it, is as it was. */
export const seasoning: UpgradeDef = {
  name: 'Sazón',
  family: 'farm',
  crafted: 2,
  stats: { spice: 3, spicyFood: 0.85 },
};
