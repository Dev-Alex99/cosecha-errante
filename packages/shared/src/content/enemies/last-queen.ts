import { sec } from '../../config.ts';
import { queen, type Reign } from './queen.ts';

export const LAST_REIGN: Reign = {
  name: 'Reina de la última noche',
  hp: 72,
  toughness: [
    [2.8, 2.8, 2.77, 2.75],
    [1.25, 1.15, 1.35, 1.25],
  ],
  damage: 32,
  rams: 45,
  bite: 16,
  heals: 0.05,
  patience: sec(55),
  steps: [
    [0.75, 'dive'],
    [0.45, 'shed'],
  ],
  // She already brings the forest with her.
  mends: null,
  aims: 0.8,
  chain: 2,
  radius: 27,
  tall: 66,
};

/** She comes back where the journey ends, bigger and with her three phases closer together. */
export const lastQueen = queen(LAST_REIGN);
