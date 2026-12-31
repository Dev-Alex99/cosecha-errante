import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const slowFire: UpgradeCard = {
  icon: 'crafted.slowFire',
  text: (_, after) => `El chile quema ${seconds(after.burnTicks)} y se contagia`,
  loses: (before, after) => `La llamarada hiere ${after.flameDamage} y no ${before.flameDamage}`,
};
