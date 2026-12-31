import { BUILDINGS, Building, Crop, FOUNTAIN, HILL, WAY, type BuildingId, type CropKind } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { RAMPS, colour } from '../art/palette.ts';
import { play, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import { GRANARY_RAISED, LOOKOUT_RAISED, SEEDHOUSE_RAISED, WORKSHOP_RAISED } from './raised.ts';
import { lantern } from './land.ts';
import { inWood, type RaisedCard } from './raising.ts';

// What stands at the village, and what comes back to it. Only `render/village.ts` uses it, and it arrives with it.

interface Place {
  readonly x: number;
  readonly y: number;
}
export interface BuildingCard {
  /** The foot of its front, in the middle. Whoever hands something over stands in front of it. */
  at: Place;
  /** What is seen of it with each level, from none. With more than there are, the last one. */
  stages: readonly Clip[];
  /** How it goes from one to the next. Null if nobody can rebuild it yet. */
  raised: RaisedCard | null;
  /** From its first level on, once it gets dark. */
  light: Light | null;
  /** The board that says what it will be, until its first level. */
  sign: { clip: Clip; at: Place };
}

/** What makes a building of a ruin. */
interface Raisable {
  /** What is seen of it with each level. */
  stages: readonly ClipName[];
  maps: RaisedCard['maps'];
  /** As that of any lamp, but for what it says. */
  light: Pick<Light, 'radius' | 'up'> & Partial<Light>;
}
type Name = 'granary' | 'seedhouse' | 'workshop' | 'inn' | 'lookout';
/** What is left of it, which is all that is seen while nobody can rebuild it. */
const ruin = (name: Name, clip: ClipName, at: Place, x: number, y: number): BuildingCard => ({
  at,
  stages: [play(clip)],
  raised: null,
  light: null,
  sign: { clip: play(`sign.${name}`), at: { x, y } },
});
/** The same building once it can be raised. */
const raisable = (left: BuildingCard, { stages, maps, light }: Raisable): BuildingCard => ({
  ...left,
  stages: [...left.stages, ...stages.map((stage) => play(stage))],
  raised: { maps, ...inWood },
  light: { color: 0xffcd80, night: 0.9, halo: 0, ...light },
});
/** `up`: from where whoever hands something over stands to the foot of its front. */
const foot = (id: BuildingId, up: number): Place => ({ x: BUILDINGS[id].at.x, y: BUILDINGS[id].at.y - up });

export const BUILDING_CARDS: Readonly<Record<BuildingId, BuildingCard>> = {
  [Building.Granary]: raisable(ruin('granary', 'granary.ruin', foot(Building.Granary, 12), 530, 34), {
    stages: ['granary.first', 'granary.second', 'granary.third'],
    maps: GRANARY_RAISED,
    light: { radius: 84, up: 6 },
  }),
  [Building.Seedhouse]: raisable(ruin('seedhouse', 'seedhouse.ruin', foot(Building.Seedhouse, 14), 582, 162), {
    stages: ['seedhouse.first'],
    maps: SEEDHOUSE_RAISED,
    // Green, through the glass.
    light: { radius: 92, color: 0xd8f0a0, up: 14 },
  }),
  [Building.Workshop]: raisable(ruin('workshop', 'workshop.ruin', foot(Building.Workshop, 12), 808, 26), {
    stages: ['workshop.first'],
    maps: WORKSHOP_RAISED,
    // That of the forge, which is at its left.
    light: { radius: 88, color: 0xffa050, up: 6 },
  }),
  [Building.Inn]: ruin('inn', 'ruins.inn', foot(Building.Inn, 14), 672, -32),
  [Building.Lookout]: raisable(ruin('lookout', 'lookout.ruin', { x: 964, y: 6 }, 934, 38), {
    stages: ['lookout.first'],
    maps: LOOKOUT_RAISED,
    // It comes out of the room at the top, and gets as far as the way there.
    light: { radius: 96, up: 60 },
  }),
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

/**
 * What the beast lays from its shell to the village: `boards` over the roots, that go ahead of them. All of it comes in
 * `seconds`, and one of each `every` boards is heard. What is before `edge` goes over its shell, and the rest, under its
 * head.
 */
export const WALKWAY = {
  clips: { boards: play('walkway.boards').clip, roots: play('walkway.roots').clip },
  at: { x: 232, y: -14 },
  /** The middle of it. */
  y: WAY.from.y,
  boards: { count: 34, wide: 8, long: 148 },
  edge: 320,
  seconds: 1.5,
  every: 4,
  sound: 'plank',
  dust: colour(RAMPS.soil[4]),
  lamps: [
    { x: 334, y: WAY.from.y + 26 },
    { x: 414, y: WAY.from.y + 24 },
  ],
} as const;

/** While it is beyond the right of the screen: towards where its gate is, and how many units it swings that way. */
export const WAY_SIGN = { clip: play('way.sign'), at: WAY.to, swings: 3 } as const;

/** The land under all of it, and how much of it is green again with each level that is finished. */
export const LAND = {
  clip: play('village.hill'),
  green: play('village.green'),
  at: HILL,
  greens: [0, 0.5, 0.8, 1],
} as const;

/** What else there is, from that level on and until that other one, counting those of all the buildings. */
export interface Detail {
  from: number;
  until?: number;
  /** One over the other. */
  clips: readonly Clip[];
  at: Place;
  /** Units in front of its place: what hangs over the rest. */
  over?: number;
  /** Once it gets dark, and what is seen of it then. */
  light?: Light;
  lit?: Clip;
}
/** Its lamps are on the posts of the gate, which is open where the way from the shell comes in. */
const post = (side: 1 | -1): Detail => ({
  from: 0,
  clips: [play('gate.out')],
  lit: play('gate.lit'),
  light: { ...lantern.light, up: 42 },
  at: { x: 480, y: WAY.to.y + side * 39 },
});
const fountain: Place = { x: (FOUNTAIN.left + FOUNTAIN.right) / 2, y: FOUNTAIN.bottom - 8 };
const lamp = (from: number, x: number, y: number): Detail => ({
  from,
  clips: [lantern.clips.out],
  lit: lantern.clips.lit,
  light: lantern.light,
  at: { x, y },
});
const tree = (from: number, trunk: ClipName, crown: ClipName, x: number, y: number): Detail => ({
  from,
  clips: [play(trunk), play(crown)],
  at: { x, y },
});
export const DETAILS: readonly Detail[] = [
  { from: 0, until: 1, clips: [play('fountain.dry')], at: fountain },
  { from: 1, clips: [play('fountain.runs')], at: fountain },
  post(-1),
  post(1),
  lamp(1, 518, 40),
  lamp(1, 668, 30),
  lamp(1, 776, 34),
  lamp(2, 672, 106),
  lamp(2, 760, 116),
  lamp(3, 906, 30),
  { from: 2, clips: [play('market.cart')], at: { x: 552, y: 84 } },
  { from: 3, clips: [play('market.stall')], at: { x: 796, y: 92 } },
  { from: 3, clips: [play('flags.short')], at: { x: 640, y: -54 }, over: 60 },
  { from: 3, clips: [play('flags.long')], at: { x: 755, y: -78 }, over: 70 },
  tree(1, 'forest.stem', 'forest.young', 742, 168),
  tree(2, 'forest.trunk', 'forest.cherry', 536, -46),
  tree(3, 'forest.trunk', 'forest.cherry', 806, -88),
  tree(3, 'forest.trunk', 'forest.cherry', 868, 122),
];
