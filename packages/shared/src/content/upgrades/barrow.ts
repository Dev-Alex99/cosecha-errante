import { sec } from '../../config.ts';
import type { UpgradeDef } from '../defs.ts';

/** How long whoever fills it pushes it, and what is left of their speed meanwhile. */
export const BARROW = { ticks: sec(2), pace: 0.5 } as const;

/** One press pulls out everything that is ready in the bed: it pays to wait for all of it, and not to be in a hurry afterwards. */
export const barrow: UpgradeDef = {
  name: 'Carretilla',
  family: 'farm',
  crafted: 2,
  stats: { barrow: 2 },
};
