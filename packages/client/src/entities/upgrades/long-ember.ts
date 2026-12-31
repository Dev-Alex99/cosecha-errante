import { TICK_RATE } from '@ce/shared';
import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const longEmber: UpgradeCard = {
  icon: 'upgrade.longEmber',
  text: (before, after) => `El chile quema ${seconds(after.burnTicks)} y no ${before.burnTicks / TICK_RATE}`,
};
