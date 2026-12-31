import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// Pinches of spice, one of each colour: they come off the head of the beast while it tastes them (render/savour.ts).

const SIDE = 14;
const MIDDLE = SIDE / 2;
const blank = (): Sketch => new Sketch(SIDE, SIDE);
const pinch = (ramp: Ramp): Pose[] =>
  [0, 1].map((i) => ({
    glow: star(
      blank().ball(MIDDLE, MIDDLE, 2.2 - i * 0.5, 2.2 - i * 0.5, ramp),
      MIDDLE - i,
      MIDDLE - 1,
      i,
      SIGNS.spark,
    ),
  }));
const clip = (ramp: Ramp): ReturnType<typeof film> => film(pinch(ramp), { ticks: 2, loop: true, outline: false });

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  clips: {
    red: clip(RAMPS.chili.slice(2)),
    gold: clip(RAMPS.straw.slice(2)),
    green: clip(RAMPS.leaf.slice(2)),
  },
} satisfies EntityDrawing;
