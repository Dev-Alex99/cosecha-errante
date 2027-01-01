import { DT, MOUTH, type CropKind } from '@ce/shared';
import type { Act } from './card.ts';
import { CROP_CARDS } from './index.ts';

// What whoever feeds the beast from afar throws. It flies over whatever is in between and goes into its mouth, which opens
// in time: from then on it eats as always.

/** Seconds that it flies for, and what pulls it down. */
const FLIGHT = 0.62,
  WEIGHT = 520;
/** Where the mouth shuts on what is given in the hand, and seconds that it takes: see `given` (crops/common.ts). */
const JAWS = { x: MOUTH.x + 151, y: 3 },
  SHUTS = 0.43;
/** From a hand. */
const UP = 10;

/** Ticks from the throw until the beast does what it does with what is given to it. */
export const TILL_BITE = Math.round((FLIGHT - SHUTS) / DT);

export const TOSS: Act = {
  show(fx, x, y, crop) {
    const from = y - UP;
    fx.add(CROP_CARDS[crop as CropKind].pickup.lie.clip, x, from, {
      vx: (JAWS.x - x) / FLIGHT,
      vy: (JAWS.y - from) / FLIGHT - (WEIGHT * FLIGHT) / 2,
      g: WEIGHT,
      life: FLIGHT,
    });
  },
  clip: null,
  sound: 'toss',
};

/** The same as from the hand, but it is already on its way. */
export const bite = (crop: number): Act => ({ ...CROP_CARDS[crop as CropKind].given, show: null });
