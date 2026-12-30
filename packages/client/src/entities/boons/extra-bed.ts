import { BED_PLOTS } from '@ce/shared';
import type { BoonCard } from '../card.ts';

export const extraBed: BoonCard = {
  icon: 'boon.extraBed',
  text: () => `Se abre otro bancal, con ${BED_PLOTS} parcelas más`,
  // The bed itself is seen and heard when it opens: `BED_OPENS`.
  gained: { show: null, clip: null, sound: 'boon' },
  at: { x: 0, y: 0 },
};
