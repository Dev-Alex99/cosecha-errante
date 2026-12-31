import { sec } from '../../config.ts';
import { queen, type Reign } from './queen.ts';

export const LAST_REIGN: Reign = {
  name: 'Reina de la última noche',
  hp: 85,
  toughness: [
    [1.1, 1.4, 1.5, 1.4],
    [0.8, 0.6, 1, 1.05],
  ],
  damage: 32,
  rams: 45,
  bite: 6,
  heals: 0.05,
  patience: sec(75),
  steps: [
    [0.75, 'dive'],
    [0.45, 'shed'],
  ],
  aims: 0.8,
  chain: 2,
  radius: 27,
  tall: 66,
};

/** She comes back where the journey ends, bigger and with her three phases closer together. */
export const lastQueen = queen(LAST_REIGN);
