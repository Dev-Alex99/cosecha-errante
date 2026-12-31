import type { BoonDef } from '../defs.ts';

/** Water also reaches the dry plants next to the one that is watered, in its own bed: then, those next to them too. */
export const well: BoonDef = { name: 'Pozo', levels: [{ spill: 1 }, { spill: 1 }] };
