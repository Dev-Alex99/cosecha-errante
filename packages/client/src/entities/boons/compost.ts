import type { BoonCard } from '../card.ts';
import { HEAP_AT, breaksGround } from '../works.ts';

export const compost: BoonCard = {
  icon: 'boon.compost',
  text: (_, after) => `Las ${after.compost} primeras plantas de cada día crecen mucho antes`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: HEAP_AT,
};
