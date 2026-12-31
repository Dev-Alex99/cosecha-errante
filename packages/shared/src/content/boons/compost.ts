import type { BoonDef } from '../defs.ts';

/** So many plants, the first of each day, grow faster: `COMPOST_GROWTH` says how much. */
export const compost: BoonDef = { name: 'Abono', levels: [{ compost: 4 }, { compost: 4 }, { compost: 4 }] };
