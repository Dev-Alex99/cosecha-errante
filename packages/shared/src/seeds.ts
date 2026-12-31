import { CROPS, Crop, isCrop, type CropKind } from './content/index.ts';
import { openedBy, type Village } from './village.ts';

// The crops of a journey. The beast carries the seeds of some, always as many, and the others stay at home: nobody plants
// them, nothing leaves any on the ground, and no upgrade speaks of them.

/** By the key that takes each one. */
export type Seeds = readonly CropKind[];
/** Those of whoever has not chosen. */
export const USUAL_SEEDS: Seeds = [Crop.Corn, Crop.Chili, Crop.Pumpkin];

/** As many as there have to be, and each one once. In any order: see `inOrder`. */
export const isSeeds = (raw: unknown): raw is Seeds =>
  Array.isArray(raw) &&
  raw.length === USUAL_SEEDS.length &&
  new Set(raw).size === raw.length &&
  raw.every((crop) => Number.isInteger(crop) && isCrop(crop));

/**
 * Whether a team can ask for them. `World.setSeeds` takes any that exist, for the scenarios and the bots: this is for what
 * comes from outside, an order or a file. Besides the usual ones, those that their village has opened: see the seedhouse.
 */
export function canAskFor(seeds: Seeds, village: Village): boolean {
  const opened = openedBy(village);
  return seeds.every((crop) => USUAL_SEEDS.includes(crop) || opened.includes(crop));
}

/** Each of the usual ones keeps its key, and another one takes that of whichever stays at home. */
export function inOrder(seeds: Seeds): Seeds {
  const others = seeds.filter((crop) => !USUAL_SEEDS.includes(crop)).toSorted((a, b) => a - b);
  return USUAL_SEEDS.map((crop) => (seeds.includes(crop) ? crop : others.shift()!));
}

/** One bit for each crop, for what only has room for a byte: no id is over 7. */
export const seedBits = (seeds: Seeds): number => seeds.reduce<number>((bits, crop) => bits | (1 << crop), 0);
export const seedsOf = (bits: number): Seeds =>
  [...CROPS.keys()].filter(isCrop).filter((crop) => (bits & (1 << crop)) !== 0);

/** What there is in the store when a journey starts. */
export const firstStock = (seeds: Seeds): number[] =>
  CROPS.map(({ start }, crop) => (seeds.includes(crop as CropKind) ? start : 0));

/** What a store with so many units of each crop, in the order of their ids, looks like: the rest has none. */
export const storeOf = (...units: number[]): number[] => [...units, ...CROPS.slice(units.length).map(() => 0)];
