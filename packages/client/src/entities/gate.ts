import { RAMPS, colour } from '../art/palette.ts';
import { play } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import { SUN_COMES } from './pass.ts';

// The way out of the pass, and the sun that comes up in it. Only `render/pass.ts` uses it, and it arrives with it.

/**
 * Its rocks, from the middle of the shell of a beast that has already arrived. `pick`: which of the drawings. The ones
 * that are far behind come first: they say, half a minute before, that the land is changing.
 */
export const CRAGS: readonly (readonly [x: number, y: number, pick: number])[] = [
  [-1180, 262, 2],
  [-960, -196, 2],
  [-790, 250, 2],
  [-640, -188, 1],
  [-520, 286, 1],
  [-455, -178, 2],
  [-392, 268, 0],
  [-376, -120, 1],
  [-296, -196, 0],
  [-262, 276, 1],
  [-400, 120, 2],
  [-90, -214, 2],
  [70, 268, 2],
  [252, -204, 1],
  [300, 262, 0],
  [352, -164, 0],
  [388, 226, 1],
  [560, -150, 1],
  [610, 220, 0],
  [720, -190, 0],
  [800, 250, 2],
];
/** The two that stand on each side of the way out, with a sun cut in them. The furthest one first. */
export const GATE: readonly (readonly [x: number, y: number])[] = [
  [408, -74],
  [404, 172],
];
/** From the feet of one of them to its sun. */
export const CARVED_UP = 58;
export const CARVED: Light = { radius: 70, color: 0xffdf90, night: 0.9, halo: 0.35, up: 0 };

/** What flies from its suns when the way is free. */
export const GILT = colour(RAMPS.straw[4]);

export const PASS_CLIPS = {
  crag: 'pass.crag',
  gate: 'pass.gate',
  lit: 'pass.gateLit',
  eyes: play('pass.eyes'),
} as const;

/** The sun that comes up between the two when the last night ends: seconds until it does, and those it takes. */
export const SUNRISE = {
  from: SUN_COMES,
  lasts: 2,
  at: { x: 480, y: 10 },
  /** At the start and at the end. */
  radius: [120, 1150],
  /** Seconds since it started from which there is too much light to see it, and what it takes to be gone. */
  fades: [3, 2.4],
  light: { color: 0xffe2a6, night: 1, halo: 0.42, up: 0 },
  /** Seconds between two petals, and until the last one. */
  petals: 0.05,
  petalsUntil: 6,
  tints: [colour(RAMPS.locustWing[2]), colour(RAMPS.linen[4]), colour(RAMPS.straw[4])],
} as const;
