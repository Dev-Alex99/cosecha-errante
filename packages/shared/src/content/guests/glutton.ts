import type { GuestDef } from '../defs.ts';

/** Their speed while they run, times the usual one. */
export const RUNS = 1.4;

/** Eats too, out of the store of all, and by day heals by herself three times slower. */
export const glutton: GuestDef = { name: 'La golosa', level: 2, stats: { appetite: 1, regen: 1 } };
