import { sec } from '../../config.ts';
import type { NestDef } from '../defs.ts';

// The nests that the Queen lays while she fights. What they do is in minds/queen-brood.ts.

export const BROOD = {
  /** What there is inside, for each difficulty and with 1, 2, 3 and 4 players: in points of what its enemies cost. */
  holds: [
    [2, 5, 6, 8],
    [4, 6, 8, 10],
  ],
  /** Ticks until it opens by itself: what there is to break it. */
  hatches: sec(8),
} as const;

export const brood: NestDef<'laid' | 'open'> = {
  family: 'nest',
  name: 'Puesta de la Reina',
  states: { laid: { ticks: BROOD.hatches }, open: { untouchable: true } },
  /** As any nest: a flame or a bomb breaks it, and stones and corn bounce off. */
  hp: 27,
  armour: 11,
  speed: 0,
  radius: 10,
  damage: 0,
  flies: false,
  rooted: true,
};
