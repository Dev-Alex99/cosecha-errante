import { BARROW } from '@ce/shared';
import { seconds } from '../../meal.ts';
import type { UpgradeCard } from '../card.ts';

export const barrow: UpgradeCard = {
  icon: 'crafted.barrow',
  text: () => 'Cosechas de una vez todo lo listo del bancal',
  loses: () => `Después andas un ${Math.round((1 - BARROW.pace) * 100)}% más lento ${seconds(BARROW.ticks)}`,
};
