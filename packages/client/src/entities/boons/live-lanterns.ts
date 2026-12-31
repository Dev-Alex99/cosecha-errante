import { percent } from '../percent.ts';
import type { BoonCard } from '../card.ts';

export const liveLanterns: BoonCard = {
  icon: 'boon.liveLanterns',
  text: (before, { dazzle }) =>
    `Junto a un farol, los parásitos van un ${percent(dazzle)} más despacio${before.dazzle > 0 ? `, y no un ${percent(before.dazzle)}` : ''}`,
  gained: { show: null, clip: null, sound: 'boon' },
  at: { x: 0, y: 0 },
};
