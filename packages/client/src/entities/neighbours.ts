import type { ClipName } from '../art/atlas.ts';

// Who lives in the village, and where they go. Each one walks from a place to the next one and stays there for a while.

export interface Place {
  readonly x: number;
  readonly y: number;
}
export interface NeighbourCard {
  /** Levels that must be finished in the village, all buildings together, for them to come back. */
  from: number;
  /** She comes back with the inn, and `from` is one of its levels. */
  hosts?: true;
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
/** With something to do they walk faster. */
export const HURRY = 2.4;
/** Seconds into the clip of whoever hammers in which the blow lands, and what it lasts. */
export const BLOW = { at: 0.25, every: 0.5, sound: 'hammer' } as const;

type Round = readonly (readonly [x: number, y: number])[];
const placesOf = (round: Round): readonly Place[] => round.map(([x, y]) => ({ x, y }));

/** Each one has all these drawings. */
const person = (
  who: 'mason' | 'child' | 'baker' | 'miller',
  from: number,
  pace: number,
  round: Round,
): NeighbourCard => ({
  from,
  round: placesOf(round),
  walk: `neighbour.${who}Walk`,
  stand: `neighbour.${who}Stand`,
  cheer: `neighbour.${who}Cheer`,
  pace,
});
const hen = (round: Round): NeighbourCard => ({
  from: 2,
  round: placesOf(round),
  walk: 'hen.walk',
  stand: 'hen.peck',
  cheer: 'hen.walk',
  pace: 15,
});

export const NEIGHBOURS: readonly NeighbourCard[] = [
  {
    ...person('mason', 0, 24, [
      [600, 84],
      [664, 78],
      [652, 22],
      [670, 74],
      [640, 94],
    ]),
    works: { clip: 'neighbour.masonWork', at: 2, flip: -1 },
  },
  person('child', 1, 38, [
    [676, 82],
    [640, 100],
    [704, 112],
    [764, 92],
    [758, 28],
    [682, 22],
  ]),
  person('baker', 1, 22, [
    [768, 84],
    [680, 88],
    [678, 20],
    [712, -30],
    [762, 14],
  ]),
  {
    ...person('miller', 2, 24, [
      [800, 112],
      [702, 100],
      [560, 74],
      [528, 66],
      [528, 24],
      [524, 72],
      [600, 90],
    ]),
    works: { clip: 'neighbour.millerWork', at: 4, flip: 1 },
  },
  hen([
    [640, 84],
    [618, 76],
    [628, 94],
  ]),
  hen([
    [660, 96],
    [672, 108],
    [646, 112],
  ]),
  hen([
    [548, 100],
    [572, 108],
    [560, 92],
  ]),
];
