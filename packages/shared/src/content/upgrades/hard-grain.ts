import type { UpgradeDef } from '../defs.ts';

/** Each grain goes through the first one it hits, and hurts one more. It bounces off a nest all the same. */
export const hardGrain: UpgradeDef = { name: 'Grano duro', stats: { kernelHits: 2 } };
