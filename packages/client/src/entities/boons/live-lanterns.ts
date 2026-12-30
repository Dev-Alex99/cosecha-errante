import type { BoonCard } from '../card.ts';

export const liveLanterns: BoonCard = {
  icon: 'boon.liveLanterns',
  text: (_, { dazzle }) => `Junto a un farol, los parásitos van un ${Math.round(dazzle * 100)}% más despacio`,
  gained: { show: null, clip: null, sound: 'boon' },
  at: { x: 0, y: 0 },
};
