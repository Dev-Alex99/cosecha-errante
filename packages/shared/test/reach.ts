import { CROPS, ENEMIES, type CropKind, type Enemy } from '../src/index.ts';

// How far the bots believe that each shot gets, and where they stop to throw it: see reach.test.ts.

/** How far from the middle of somebody it still hits them: what touches their side does too, and the big ones are wide. */
const farthest = (crop: CropKind, { kind }: Pick<Enemy, 'kind'>): number =>
  CROPS[crop].reach.range + ENEMIES[kind].radius;
/** Whether a shot gets to somebody who is that far. */
export const reaches = (crop: CropKind, e: Pick<Enemy, 'kind'>, d: number): boolean => d <= farthest(crop, e);

/** Steps that they take inside of that, so that whoever steps back a little is still hit. */
const INSIDE = 16;
/** How far from somebody they stop to throw it at them. */
export const standFor = (crop: CropKind, e: Pick<Enemy, 'kind'>): number => farthest(crop, e) - INSIDE;
