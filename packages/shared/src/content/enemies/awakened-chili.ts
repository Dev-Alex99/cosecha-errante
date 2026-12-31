import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { LOOSE, type Loose } from './states.ts';

export const CHARGE = { from: 95, speed: 250, ticks: 14, warning: 16 } as const;

export const awakenedChili: AwakenedDef<'walk' | 'brace' | 'charge' | Loose> = {
  family: 'awakened',
  name: 'Chile despierto',
  states: { walk: {}, brace: { ticks: CHARGE.warning }, charge: { ticks: CHARGE.ticks }, ...LOOSE },
  hp: 60,
  speed: 58,
  radius: 7,
  damage: 18,
  flies: false,
  crop: Crop.Chili,
};
