import type { UpgradeCard } from '../card.ts';

/** What is seen and heard when it acts is `Ev.Feast`, in events.ts. */
export const bigRation: UpgradeCard = {
  icon: 'upgrade.bigRation',
  text: (before, after) =>
    `Lo que das a la bestia alimenta un ${Math.round((after.ration / before.ration - 1) * 100)}% más`,
};
