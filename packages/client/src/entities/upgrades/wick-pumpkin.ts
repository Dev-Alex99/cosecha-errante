import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const wickPumpkin: UpgradeCard = {
  icon: 'crafted.wickPumpkin',
  text: (before, after) =>
    `Alcanza un ${Math.round((after.bombRadius / before.bombRadius - 1) * 100)}% más y hiere ${after.bombDamage} y no ${before.bombDamage}`,
  loses: (_, after) => `Revienta ${seconds(after.wick)} después de caer`,
};
