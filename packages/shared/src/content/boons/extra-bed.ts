import type { BoonDef } from '../defs.ts';

/** The next bed of `PLOTS`, the same as if one more player had come. With four players there is no place for another. */
export const extraBed: BoonDef = { name: 'Huerto extra', levels: [{ beds: 1 }] };
