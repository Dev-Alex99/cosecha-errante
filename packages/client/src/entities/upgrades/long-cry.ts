import { TICK_RATE } from '@ce/shared';
import type { UpgradeCard } from '../card.ts';

export const longCry: UpgradeCard = {
  icon: 'upgrade.longCry',
  text: (before, after) => `El llanto dura ${after.tearTicks / TICK_RATE} s y no ${before.tearTicks / TICK_RATE}`,
};
