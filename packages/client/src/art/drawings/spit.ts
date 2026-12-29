import type { EntityDrawing } from '../drawing.ts';
import { INK, SIGNS } from '../palette.ts';
import { around, burst, cycle, film, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What a wasp spits, held by its middle: a drop that wobbles with a smaller one around it. A shot flies this much over
// the place where it is.

const SIDE = 24;
const MIDDLE = SIDE / 2;
const HIGH = 5;
const blank = (): Sketch => new Sketch(SIDE, SIDE + 8);

function drop(turn: number): Pose {
  const wide = 3.9 + wave(turn * 2) * 0.8,
    tall = 3.9 - wave(turn * 2) * 0.8;
  const angle = turn * Math.PI * 2;
  return {
    body: blank()
      .ball(MIDDLE + Math.cos(angle) * 5.5, MIDDLE + Math.sin(angle) * 5, 1.5, 1.5, [SIGNS.danger])
      .ball(MIDDLE, MIDDLE, wide, tall, [SIGNS.danger])
      .ball(MIDDLE, MIDDLE, wide - 1.6, tall - 1.6, [SIGNS.dangerEdge]),
  };
}

/** It goes flat on the ground and jumps back in drops. */
function splash(t: number): Pose {
  const body = blank().ball(MIDDLE, MIDDLE + HIGH, 3 + t * 5, 1.6 - t, [SIGNS.danger]);
  return {
    body: burst(body, MIDDLE, MIDDLE + 1, t, {
      angles: around(6, 0.08),
      reach: 8,
      flat: 0.6,
      fall: HIGH,
      rise: 3,
      size: 2,
      ramp: [SIGNS.danger, SIGNS.dangerEdge],
    }),
  };
}

export default {
  pack: 'night',
  size: { width: SIDE, height: SIDE + 8 },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    fly: film(cycle(4, drop), { ticks: 2, loop: true }),
    spent: film([0.15, 0.5, 0.85].map(splash), { ticks: [2, 2, 3] }),
  },
} satisfies EntityDrawing;
