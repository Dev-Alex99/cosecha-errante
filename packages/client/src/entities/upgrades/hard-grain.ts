import type { UpgradeCard } from '../card.ts';

export const hardGrain: UpgradeCard = {
  icon: 'upgrade.hardGrain',
  text: (before, after) => `Cada grano quita ${after.kernelDamage} y no ${before.kernelDamage}, y abre nidos`,
};
