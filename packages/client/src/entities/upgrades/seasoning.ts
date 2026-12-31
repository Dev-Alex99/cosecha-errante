import type { UpgradeCard } from '../card.ts';

export const seasoning: UpgradeCard = {
  icon: 'crafted.seasoning',
  text: () => 'Chile y calabaza le hacen el triple',
  loses: (_, after) => `Y la alimentan un ${Math.round((1 - after.spicyFood) * 100)}% menos`,
};
