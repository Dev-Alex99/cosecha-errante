import { BUILDINGS, Building, Crop, FOUNTAIN, HILL, WAY, type BuildingId, type CropKind } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { play, type Clip } from '../render/clips.ts';

// What stands at the village. Only `render/village.ts` uses it, and it arrives with it.

interface Place {
  readonly x: number;
  readonly y: number;
}
export interface BuildingCard {
  /** The foot of its front, in the middle. Whoever hands something over stands in front of it. */
  at: Place;
  /** What is seen of it with each level, from none. With more than there are, the last one. */
  stages: readonly Clip[];
  /** The board that says what it will be, until its first level. */
  sign: { clip: Clip; at: Place };
}

const foot = (id: BuildingId, up: number): Place => ({ x: BUILDINGS[id].at.x, y: BUILDINGS[id].at.y - up });

export const BUILDING_CARDS: Readonly<Record<BuildingId, BuildingCard>> = {
  [Building.Granary]: {
    at: foot(Building.Granary, 12),
    stages: [play('granary.ruin'), play('granary.first'), play('granary.second'), play('granary.third')],
    sign: { clip: play('sign.granary'), at: { x: 530, y: 34 } },
  },
  [Building.Seedhouse]: {
    at: foot(Building.Seedhouse, 14),
    stages: [play('ruins.seedhouse')],
    sign: { clip: play('sign.seedhouse'), at: { x: 582, y: 162 } },
  },
  [Building.Workshop]: {
    at: foot(Building.Workshop, 12),
    stages: [play('ruins.workshop')],
    sign: { clip: play('sign.workshop'), at: { x: 808, y: 26 } },
  },
  [Building.Inn]: {
    at: foot(Building.Inn, 14),
    stages: [play('ruins.inn')],
    sign: { clip: play('sign.inn'), at: { x: 672, y: -32 } },
  },
  [Building.Lookout]: {
    at: { x: 964, y: 6 },
    stages: [play('ruins.lookout')],
    sign: { clip: play('sign.lookout'), at: { x: 934, y: 38 } },
  },
};

/** Of the crops that some building asks for. */
const BOARDS: Readonly<Partial<Record<CropKind, ClipName>>> = {
  [Crop.Corn]: 'wants.corn',
  [Crop.Chili]: 'wants.chili',
  [Crop.Pumpkin]: 'wants.pumpkin',
};
/** What its next level asks for, on boards over its roof: the relic goes last. On `count` goes how many are missing. */
export const WANTS = {
  crops: BOARDS,
  relic: 'wants.relic',
  count: 'wants.count',
  /** From the middle of one to that of the next, and up from the roof. */
  apart: 27,
  up: 5,
} as const;

/** While it is beyond the right of the screen: towards where its gate is, and how many units it swings that way. */
export const WAY_SIGN = { clip: play('way.sign'), at: WAY.to, swings: 3 } as const;

/** The land under all of it. */
export const LAND = { clip: play('village.hill'), at: HILL } as const;
export const FOUNTAIN_CARD = {
  clip: play('fountain.dry'),
  at: { x: (FOUNTAIN.left + FOUNTAIN.right) / 2, y: FOUNTAIN.bottom - 8 },
} as const;
