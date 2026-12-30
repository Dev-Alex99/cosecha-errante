import type { BoonDef } from '../defs.ts';

/** The next bed of `PLOTS`, the same as if one more player had come. */
export const extraBed: BoonDef = { name: 'Huerto extra', adds: { beds: 1 }, again: false };
