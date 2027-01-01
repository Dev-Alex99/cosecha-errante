import { TICK_RATE } from '@ce/shared';

// The measures of the beast seen from beside it. Everything is counted from the middle of the shell, on the line where it
// treads.

/** How high the shell is while it is a hill, and once it stands. */
export const LIES = 10,
  STANDS = 112;
/** Where its neck comes out of the shell, and how much higher it lies while it sleeps on the ground. */
export const NECK = { x: 322, y: 16, asleep: 40 } as const;
/** Where a leg goes under the shell, and how far it is in its walk from the first one. The first two are of the far side. */
export const LEGS = [
  { x: -150, late: 0, far: true },
  { x: 165, late: 0.5, far: true },
  { x: -205, late: 0.5, far: false },
  { x: 205, late: 0, far: false },
] as const;
/** Ticks that a foot is on the ground in each turn of its walk, and how far back the land takes it meanwhile. */
export const TREADS = 56,
  TAKES = 82;
/** How much faster than its drawing it walks here, and the land with it. */
export const PACE = 1.35;
export const SPEED = (TAKES / TREADS) * PACE * TICK_RATE;
