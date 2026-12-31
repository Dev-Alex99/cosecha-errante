import { percent } from '../percent.ts';
import type { BoonCard } from '../card.ts';
import { WORKS, breaksGround } from '../works.ts';

export const strongRoots: BoonCard = {
  icon: 'boon.strongRoots',
  text: (before, { bark }) =>
    `Cada mordisco al corazón le quita un ${percent(bark)} menos${before.bark > 0 ? `, y no un ${percent(before.bark)}` : ''}`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: WORKS.bark.at,
};
