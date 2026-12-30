import type { BoonCard } from '../card.ts';
import { WORKS, breaksGround } from '../works.ts';

export const strongRoots: BoonCard = {
  icon: 'boon.strongRoots',
  text: (_, { bark }) => `Cada mordisco al corazón le quita un ${Math.round(bark * 100)}% menos`,
  gained: { show: breaksGround, clip: null, sound: 'boonBuild' },
  at: WORKS.bark.at,
};
