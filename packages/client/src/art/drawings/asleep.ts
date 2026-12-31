import type { EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { SIZE, X, Y, sleeper } from '../plants.ts';
import { ripe as chili } from './chili.ts';
import { ripe as corn } from './corn.ts';
import { ripe as pumpkin } from './pumpkin.ts';

// What is ripe while the beast watches over it: see render/vigil.ts, which makes it breathe. It nods, it is asleep and it
// stretches when somebody comes back.

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: { corn: sleeper(corn, 0.86, 3), chili: sleeper(chili, 0.86, 1.5), pumpkin: sleeper(pumpkin, 0.88, 1) },
};
export default drawing;
