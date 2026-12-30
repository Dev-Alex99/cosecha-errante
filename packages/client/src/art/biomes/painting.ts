import { PLOTS } from '@ce/shared';
import { PATH, clamp, type ToPath } from '../land.ts';
import { noise, type Rgb } from '../pixels.ts';
import { TILE } from './places.ts';

// What the painters of the biomes share. A worker paints with it: there is no page here.

/** What there is to know of a point of the land. */
export interface Point {
  color: Rgb;
  /** How deep it is under water, lava or ice, from 0, which is the shore, to 1. Without it, there is none. */
  deep?: number;
  /** How much of what burns reaches it, from 0 to 1. What is deep has all of it. */
  glow?: number;
}

/** A point of the shell, from its middle. */
export interface Spot {
  x: number;
  y: number;
  /** What there would be without the biome. */
  own: Rgb;
}
/** Of its grass. */
export interface GrassSpot extends Spot {
  /** From the heart, 0, to where the grass ends, 1. */
  inside: number;
  /** How far the paths and what people use are. */
  path: ToPath;
}
/** Of the plates of its edge. */
export interface PlateSpot extends Spot {
  /** From the grass, 0, to the outside, 1. */
  across: number;
  /** Which plate it is on, and how far along it. */
  turn: number;
}
/** Of the legs and the tail. */
export interface SkinSpot {
  x: number;
  y: number;
  /** From its top, 0, to its middle, 1, and on. */
  down: number;
  /** What one more point adds to it. */
  each: number;
}

/** How a biome changes what the beast is and walks on. The same point is always the same. */
export interface Painter {
  land(x: number, y: number): Point;
  grass(spot: GrassSpot): Rgb;
  plate(spot: PlateSpot): Rgb;
  /** `down`: from the edge. */
  side(x: number, down: number, own: Rgb): Rgb;
  /** Null where the skin is seen. */
  skin(spot: SkinSpot): Rgb | null;
}

/** A number from 0 to 1 for each pair of whole numbers. */
export const dice = (x: number, y: number, salt = 0): number => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export const smooth = (from: number, to: number, n: number): number => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** Repeats with the tile. */
export const tiled = (x: number, y: number, cell: number): number => noise(x, y, cell, TILE);
export const around = (n: number): number => ((n % TILE) + TILE) % TILE;

/**
 * Terraces: ground that goes up in steps, each one with its lip lit from above and its shade below. Every point asks for
 * those around it, and working out how high each one is takes most of the time, so it is done only once.
 */
export function terraces(height: (x: number, y: number) => number, drop: number) {
  const UNKNOWN = -128;
  let known: Int8Array | undefined;
  const level = (x: number, y: number): number => {
    known ??= new Int8Array(TILE * TILE).fill(UNKNOWN);
    const i = around(y) * TILE + around(x);
    if (known[i] === UNKNOWN) known[i] = Math.floor(height(x, y));
    return known[i];
  };
  return (x: number, y: number) => {
    const here = level(x, y);
    let shade = 0;
    for (let up = 1; up <= drop; up++) if (level(x, y - up) > here) shade = Math.max(shade, drop - up + 1);
    return { here, shade, lip: level(x, y - 1) < here || level(x - 1, y) < here };
  };
}

/** How far a point of the shell is from what people use: what settles there gathers away from it. */
export function untrodden(x: number, y: number, path: ToPath): number {
  let near = path(x, y) - PATH;
  for (const plot of PLOTS) near = Math.min(near, Math.max(Math.abs(x - plot.x) - 11, Math.abs(y - plot.y) - 10));
  return near;
}
