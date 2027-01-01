import { seconds } from '../../meal.ts';
import { TICK_RATE } from '@ce/shared';
import type { UpgradeCard } from '../card.ts';

export const waterTears: UpgradeCard = {
  icon: 'crafted.waterTears',
  text: () => 'Tu llanto riega los surcos secos que toca',
  loses: (before, after) => `Dura ${seconds(after.tearTicks)} y no ${before.tearTicks / TICK_RATE}`,
};
