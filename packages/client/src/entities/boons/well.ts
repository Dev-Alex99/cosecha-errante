import type { BoonCard } from '../card.ts';
import { WELL_AT, breaksGround } from '../works.ts';

export const well: BoonCard = {
  icon: 'boon.well',
  text: (before) =>
    before.spill === 0
      ? 'Al regar una planta se riegan también las de al lado'
      : 'Al regar una planta se riega ya todo su bancal, desde cualquiera de las tres',
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: WELL_AT,
};
