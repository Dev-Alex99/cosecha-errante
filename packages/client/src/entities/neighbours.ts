import type { ClipName } from '../art/atlas.ts';

// Who lives in the village, and where they go. Each one walks from a place to the next one and stays there for a while.

export interface Place {
  readonly x: number;
  readonly y: number;
}
export interface NeighbourCard {
  /** Levels that must be finished in the village, all buildings together, for them to come back. */
  from: number;
  /** In a straight line from one to the next, and from the last to the first, without going through any wall. */
  round: readonly Place[];
  walk: ClipName;
  /** When they get to a place, and when there is something to celebrate. */
  stand: ClipName;
  cheer: ClipName;
  /** Units in a second. */
  pace: number;
  /** With what they do while something is being built, in which of their places, and the side they look at. */
  works?: { clip: ClipName; at: number; flip: 1 | -1 };
}

/** Where whoever comes back comes in, and the plaza, where they go first. */
export const COMES_IN: readonly Place[] = [
  { x: 914, y: 44 },
  { x: 774, y: 70 },
];
/** Seconds that they stay somewhere, from the least to the most, and that they celebrate a finished level. */
export const STAYS = { least: 1.6, most: 4.8 } as const;
export const CHEERS = 2.6;
/** Before the beast leaves, everybody says goodbye. */
export const GOODBYE = 3.5;
/** With something to do they walk faster. */
export const HURRY = 2.4;
/** Seconds into the clip of whoever hammers in which the blow lands, and what it lasts. */
export const BLOW = { at: 0.25, every: 0.5, sound: 'hammer' } as const;

const pecks = (round: readonly Place[]): NeighbourCard => ({
  from: 2,
  round,
  walk: 'hen.walk',
  stand: 'hen.peck',
  cheer: 'hen.walk',
  pace: 15,
});

export const NEIGHBOURS: readonly NeighbourCard[] = [
  {
    from: 0,
    round: [
      { x: 600, y: 84 },
      { x: 664, y: 78 },
      { x: 652, y: 22 },
      { x: 670, y: 74 },
      { x: 640, y: 94 },
    ],
    walk: 'neighbour.masonWalk',
    stand: 'neighbour.masonStand',
    cheer: 'neighbour.masonCheer',
    pace: 24,
    works: { clip: 'neighbour.masonWork', at: 2, flip: -1 },
  },
  {
    from: 1,
    round: [
      { x: 676, y: 82 },
      { x: 640, y: 100 },
      { x: 704, y: 112 },
      { x: 764, y: 92 },
      { x: 758, y: 28 },
      { x: 682, y: 22 },
    ],
    walk: 'neighbour.childWalk',
    stand: 'neighbour.childStand',
    cheer: 'neighbour.childCheer',
    pace: 38,
  },
  {
    from: 1,
    round: [
      { x: 768, y: 84 },
      { x: 680, y: 88 },
      { x: 678, y: 20 },
      { x: 712, y: -30 },
      { x: 762, y: 14 },
    ],
    walk: 'neighbour.bakerWalk',
    stand: 'neighbour.bakerStand',
    cheer: 'neighbour.bakerCheer',
    pace: 22,
  },
  {
    from: 2,
    round: [
      { x: 800, y: 112 },
      { x: 702, y: 100 },
      { x: 560, y: 74 },
      { x: 528, y: 66 },
      { x: 528, y: 24 },
      { x: 524, y: 72 },
      { x: 600, y: 90 },
    ],
    walk: 'neighbour.millerWalk',
    stand: 'neighbour.millerStand',
    cheer: 'neighbour.millerCheer',
    pace: 24,
    works: { clip: 'neighbour.millerWork', at: 4, flip: 1 },
  },
  pecks([
    { x: 640, y: 84 },
    { x: 618, y: 76 },
    { x: 628, y: 94 },
  ]),
  pecks([
    { x: 660, y: 96 },
    { x: 672, y: 108 },
    { x: 646, y: 112 },
  ]),
  pecks([
    { x: 548, y: 100 },
    { x: 572, y: 108 },
    { x: 560, y: 92 },
  ]),
];
