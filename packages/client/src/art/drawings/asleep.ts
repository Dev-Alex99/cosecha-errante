import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { SIZE, X, Y, type Growing } from '../plants.ts';
import { ripe as chili } from './chili.ts';
import { ripe as corn } from './corn.ts';
import { ripe as pumpkin } from './pumpkin.ts';

// What is ripe while the beast watches over it: see render/vigil.ts, which makes it breathe. It nods, it is asleep and it
// stretches when somebody comes back.

const sleeper = (ripe: (how: Growing) => Pose, low: number, lean: number): ClipDrawing =>
  film(
    [
      ripe({ fold: 0.5, lids: 0.5, stretch: 1 - (1 - low) / 2, lean: lean / 2 }),
      ripe({ fold: 1, lids: 1, stretch: low, lean }),
      ripe({ fold: -0.5, lids: 0.5, stretch: 1.14 }),
    ],
    { ticks: 6 },
  );

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: { corn: sleeper(corn, 0.86, 3), chili: sleeper(chili, 0.86, 1.5), pumpkin: sleeper(pumpkin, 0.88, 1) },
};
export default drawing;
