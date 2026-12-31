import { LAST_NIGHT, sec } from '../../config.ts';
import { queen, type Reign } from './queen.ts';

export const FIRST_REIGN: Reign = {
  name: 'Reina del nido',
  hp: 26,
  // That of any boss, but for big teams in the high one: her own nests already are a good part of what they fight.
  toughness: [LAST_NIGHT.toughness[0], [1.5, 1, 1.35, 1.12]],
  damage: 28,
  rams: 30,
  bite: 10,
  heals: 0.08,
  patience: 0,
  steps: [
    [0.78, 'dive'],
    [0.6, 'dive'],
    [0.42, 'shed'],
  ],
  mends: { part: 0.3, alone: sec(12), minds: 0.06 },
  aims: 1,
  chain: 1,
  radius: 22,
  tall: 52,
};

/** The one of the forest. With no life left she does not die: she flees, and comes back where the journey ends. */
export const nestQueen = queen(FIRST_REIGN);
