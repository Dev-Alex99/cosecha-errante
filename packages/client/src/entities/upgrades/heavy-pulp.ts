import type { UpgradeCard } from '../card.ts';

export const heavyPulp: UpgradeCard = {
  icon: 'upgrade.heavyPulp',
  text: (before, after) =>
    `La calabaza alcanza un ${Math.round((after.bombRadius / before.bombRadius - 1) * 100)}% más lejos`,
};
