import { BUILDINGS, Building, Guest, type GuestId } from '@ce/shared';
import { play } from '../render/clips.ts';
import type { BuildingCard } from './buildings.ts';
import type { NeighbourCard } from './neighbours.ts';
import type { Maps } from './raised.ts';

// The inn as it goes up, and whoever lives there. It does not come with the village, which until then shows its ruin: only
// types can be taken from there.

/** Which of its pieces change: see `PIECE` (raised.ts). */
export const INN_RAISED = [
  [
    '',
    '',
    '',
    '..##',
    '..##',
    '..##',
    '...#',
    '..######',
    '.#######',
    '.#######',
    '.########',
    '.########',
    '.########',
    '...#####',
  ],
  [
    '..##',
    '..##',
    '..##',
    '..##',
    '..##',
    '..######',
    '..######',
    '..######',
    '.########',
    '.#######',
    '.########',
    '.####.###',
    '.#....###',
    '',
  ],
] as const satisfies Maps;

/** The foot of its front: see `BUILDING_CARDS`, which comes with the village. */
export const BUILDING_AT = { x: BUILDINGS[Building.Inn].at.x, y: BUILDINGS[Building.Inn].at.y - 14 };
/** Where each guest waits, from there, while nobody travels as them: out of the way of whoever hands something over. */
export const LODGERS: Readonly<Partial<Record<GuestId, { x: number; y: number }>>> = {
  [Guest.Singer]: { x: -46, y: 12 },
  [Guest.Muleteer]: { x: 48, y: 12 },
  [Guest.Goatherd]: { x: -68, y: 20 },
  [Guest.Glutton]: { x: 70, y: 20 },
};
/** The windowsill of the cat, upstairs. */
export const SILL = { x: 0, up: 31 } as const;

/** `raised`: what its card has once it can be raised. `lives`: who does so. */
export const INN = {
  raised: {
    stages: [play('inn.ruin'), play('inn.first'), play('inn.second')],
    raised: INN_RAISED,
    light: { radius: 80, color: 0xffcd80, night: 0.9, halo: 0, up: 8 },
  },
  lives: {
    hosts: true,
    from: 1,
    // From her door to the plaza, and by the tables of whoever sells.
    round: [
      { x: 716, y: -28 },
      { x: 762, y: 20 },
      { x: 768, y: 96 },
      { x: 762, y: 20 },
    ],
    walk: 'neighbour.innkeeperWalk',
    stand: 'neighbour.innkeeperStand',
    cheer: 'neighbour.innkeeperCheer',
    pace: 23,
  },
} as const satisfies { raised: Partial<BuildingCard>; lives: NeighbourCard };
