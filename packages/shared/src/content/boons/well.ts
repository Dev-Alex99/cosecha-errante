import type { BoonDef } from '../defs.ts';

/** Water also reaches the dry plants next to the one that is watered, in its own bed. */
export const well: BoonDef = { name: 'Pozo', adds: { spill: 1 }, again: false };
