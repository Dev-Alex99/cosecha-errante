import type { BoonCard } from '../card.ts';
import { HEAP_AT, breaksGround } from '../works.ts';

export const compost: BoonCard = {
  icon: 'boon.compost',
  text: (_, after) => `Lo primero que plantan cada día, hasta ${after.compost} plantas, crece mucho antes`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: HEAP_AT,
};
