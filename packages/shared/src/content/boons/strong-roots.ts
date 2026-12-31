import type { BoonDef } from '../defs.ts';

/** This part of each bite at the heart does nothing. Hunger, and getting up alone, cost the same as always. */
export const strongRoots: BoonDef = { name: 'Raíces fuertes', levels: [{ bark: 0.35 }, { bark: 0.15 }, { bark: 0.1 }] };
