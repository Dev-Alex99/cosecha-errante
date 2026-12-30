import type { Act, BoonCard } from '../card.ts';
import { WELL_AT, breaksGround } from '../works.ts';

export const well: BoonCard = {
  icon: 'boon.well',
  text: () => 'Al regar una planta se riegan también las de al lado',
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: WELL_AT,
};

/** The water that comes up by itself at a plant next to the one that somebody waters. */
export const spill: Act = { show: null, clip: 'works.spring', sound: 'spill' };
