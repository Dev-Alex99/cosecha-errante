import type { UpgradeCard } from '../card.ts';

export const tightCob: UpgradeCard = {
  icon: 'crafted.tightCob',
  text: (before, after) =>
    `En hilera: hasta un tercio más lejos, y cada grano hiere ${after.kernelDamage} y no ${before.kernelDamage}`,
  loses: () => 'Ya no se abren a los lados',
};
