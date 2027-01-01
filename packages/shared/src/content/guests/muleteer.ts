import type { GuestDef } from '../defs.ts';

/** Throws the food to the beast from afar, and some of it falls on the way. */
export const muleteer: GuestDef = { name: 'El arriero', level: 1, stats: { mouthReach: 125, ration: 0.75 } };
