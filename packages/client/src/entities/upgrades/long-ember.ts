import { TICK_RATE } from '@ce/shared';
import type { UpgradeCard } from '../card.ts';

export const longEmber: UpgradeCard = {
  icon: 'upgrade.longEmber',
  text: (before, after) => `El chile quema ${after.burnTicks / TICK_RATE} s y no ${before.burnTicks / TICK_RATE}`,
};
