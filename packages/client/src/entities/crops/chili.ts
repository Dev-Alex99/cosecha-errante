import { CHILI_CONE } from '@ce/shared';
import { seen } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { CropCard, Spot } from '../card.ts';
import { PLANT_SOUNDS, given, plantClips, refused } from './common.ts';

const FLAME_FLASH: Flash = { radius: 90, color: 0xff9a50, night: 1, halo: 0, up: 0, seconds: 0.3 };

/** How many tongues at each distance: together they fill what it burns, and no more. */
const ROWS = [1, 2, 3, 4];
/** How wide half a tongue is, and ticks that the fire takes to get to the end. */
const WIDE = 10,
  TRAVEL = 5;
const CONE: readonly Spot[] = ROWS.flatMap((count, row) => {
  const far = (row + 1) / ROWS.length,
    ahead = far * (CHILI_CONE.range - WIDE);
  const widest = Math.max(0, CHILI_CONE.halfAngle - Math.asin(Math.min(1, WIDE / ahead)) * 0.7);
  return Array.from({ length: count }, (_, i) => ({
    ahead,
    turn: count === 1 ? 0 : widest * ((2 * i) / (count - 1) - 1),
    up: 0,
    after: row * (TRAVEL / ROWS.length) + (i % 2) * 0.5,
  }));
});

export const chili: CropCard = {
  ...plantClips('chili', 0xff7a3a),
  asleep: 'asleep.chili',
  bead: `
    .....g
    ...gg.
    ..rrr.
    .rsrR.
    rrrR..
    RR....`,

  sounds: { ...PLANT_SOUNDS, restless: 'restlessChili', awaken: 'awakenChili' },
  given: given('chili', 'eatChili', 'feedChili'),
  refused: refused('chili'),
  eaten: { says: 'Comer chile: corres', crumbs: 0xe0503c },
  use: {
    gesture: seen('player.chili'),
    show(fx, x, y) {
      fx.jolt(2);
      fx.flash(x, y, FLAME_FLASH);
    },
    clip: 'flame.lick',
    spots: CONE,
    sound: 'flame',
  },
};
