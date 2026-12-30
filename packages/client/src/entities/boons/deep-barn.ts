import type { BoonCard } from '../card.ts';
import { BARN_AT, breaksGround } from '../works.ts';

export const deepBarn: BoonCard = {
  icon: 'boon.deepBarn',
  text: (before, after) => `En el almacén caben ${after.barn} y no ${before.barn}`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: BARN_AT,
};
