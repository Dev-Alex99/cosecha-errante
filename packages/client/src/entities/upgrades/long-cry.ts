import { TICK_RATE } from '@ce/shared';
import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const longCry: UpgradeCard = {
  icon: 'upgrade.longCry',
  text: (before, after) => `El llanto dura ${seconds(after.tearTicks)} y no ${before.tearTicks / TICK_RATE}`,
};
