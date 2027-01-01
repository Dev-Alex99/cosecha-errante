import { sec } from '../../config.ts';
import type { ShotDef } from '../defs.ts';

// The ice that the White Hunger leaves on the beds. What it does, where she calls it and that of the store are in
// minds/hunger-ice.ts.

export const FROST = {
  /** From its middle to its sides: a whole bed, and a step more around it. */
  rx: 46,
  ry: 23,
  /** Ticks that the ground whitens before it freezes: what there is to harvest a bed, or to cut her breath short. */
  warns: sec(1.9),
  damage: 14,
} as const;

export const isInFrost = (at: { x: number; y: number }, x: number, y: number): boolean =>
  ((at.x - x) / FROST.rx) ** 2 + ((at.y - y) / FROST.ry) ** 2 < 1;

/** The ground that her breath is about to reach. */
export const frost: ShotDef = { predicted: false, lands: true };
