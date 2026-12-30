import type { BoonDef } from '../defs.ts';

/** Two units more in the store. It comes again until there is no more shell to dig: see `BARN_MOST`. */
export const deepBarn: BoonDef = { name: 'Granero más hondo', adds: { barn: 2 }, again: true };
