import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const oakSling: UpgradeCard = {
  icon: 'crafted.oakSling',
  text: (before, after) => `Hiere ${after.stoneDamage} y no ${before.stoneDamage}`,
  loses: (_, after) => `Más lenta, y un cultivo cada ${seconds(after.useCooldown)}`,
};
