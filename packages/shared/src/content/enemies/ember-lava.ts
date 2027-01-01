import { sec } from '../../config.ts';
import type { ShotDef } from '../defs.ts';

// The lava that the Rescoldo calls. It comes up from under the shell, always in the same place where the ground opened.

export const LAVA = {
  /** From its middle to its sides: a whole bed, and a step more around it. */
  rx: 44,
  ry: 21,
  /** Ticks that the ground swells before it opens: what there is to harvest a bed and get out. */
  warns: sec(3),
  /** Ticks that the lava stays, and what it does to whoever stands in it, which is not more often than any other blow. */
  lasts: sec(4),
  damage: 9,
} as const;

/** Whether somebody there would burn in the one that has come up, or will, around (x, y). */
export const isInLava = (at: { x: number; y: number }, x: number, y: number, margin = 0): boolean =>
  ((at.x - x) / (LAVA.rx + margin)) ** 2 + ((at.y - y) / (LAVA.ry + margin)) ** 2 < 1;

/** The ground that is about to open. */
export const swell: ShotDef = { predicted: false, lands: true };
export const lava: ShotDef = { predicted: false, stays: true };
