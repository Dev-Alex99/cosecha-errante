import type { BoonDef } from '../defs.ts';

/** Two units more in the store, until there is no more shell to dig: see `BARN_MOST`. */
export const deepBarn: BoonDef = { name: 'Granero más hondo', levels: [{ barn: 2 }, { barn: 2 }, { barn: 2 }] };
