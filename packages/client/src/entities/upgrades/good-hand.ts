import type { UpgradeCard } from '../card.ts';

/** How many times what a ripe plant gives, in one word. */
export const TIMES: Readonly<Record<number, string>> = { 2: 'doble', 3: 'triple' };

/** What is seen and heard when it acts is `Ev.Bounty`, in events.ts. */
export const goodHand: UpgradeCard = {
  icon: 'upgrade.goodHand',
  text: (before, after) =>
    `Arrancar una planta inquieta te da el ${TIMES[after.restlessYield]} y no el ${TIMES[before.restlessYield]}`,
};
