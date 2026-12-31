import type { BoonCard } from '../card.ts';
import { HEAP_AT, breaksGround } from '../works.ts';

export const compost: BoonCard = {
  icon: 'boon.compost',
  text: (before, after) =>
    `Las ${after.compost} primeras plantas de cada día crecen mucho antes${before.compost > 0 ? `, y no solo ${before.compost}` : ''}`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: HEAP_AT,
};
