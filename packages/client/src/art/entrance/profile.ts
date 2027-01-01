import { noise } from '../pixels.ts';

// The outline of the beast from beside it, for what draws it and for the scene, which puts things on its back.

/** Half of its length, how high it is and how much its edge bends down in the middle. */
export const SIDE = { rx: 330, high: 122, sag: 15, rim: 27, belly: 44 } as const;

/** Where its edge is under that point, and how high its back is over it, without what grows there. */
export const edgeAt = (x: number): number => SIDE.sag * (1 - (x / SIDE.rx) ** 2);
export const backAt = (x: number): number =>
  SIDE.high * Math.max(0, 1 - Math.abs(x / SIDE.rx) ** 2.5) ** 0.62 + (noise(x + 900, 3, 40) - 0.5) * 7;
