import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';

export const SLAM_RADIUS = 46;

export const awakenedPumpkin: AwakenedDef = {
  family: 'awakened',
  name: 'Calabaza despierta',
  hp: 130,
  speed: 32,
  radius: 12,
  damage: 26,
  flies: false,
  crop: Crop.Pumpkin,
};
