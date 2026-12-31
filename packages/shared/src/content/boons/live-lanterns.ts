import type { BoonDef } from '../defs.ts';

/** Parasites lose this part of their speed next to a lantern, on the ground or in the air. */
export const liveLanterns: BoonDef = {
  name: 'Faroles vivos',
  levels: [{ dazzle: 0.45 }, { dazzle: 0.15 }, { dazzle: 0.1 }],
};
