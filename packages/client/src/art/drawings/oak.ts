import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, cycle, film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The stone of the oak sling, half as big again as that of the usual one (pebble.ts), and flying as high.

const SIDE = 24;
const MIDDLE = SIDE / 2;
const HIGH = 5;
const STONE = [RAMPS.ash[0], RAMPS.ash[2], RAMPS.ash[4], RAMPS.stone[1]];
const blank = (): Sketch => new Sketch(SIDE, SIDE + 6);

const stone = (turn: number): Pose => ({
  body: blank()
    .ball(MIDDLE, MIDDLE, 4.4, 3.5, STONE, { turn: turn / 2, bias: 0.2 })
    .ball(MIDDLE - 1.2, MIDDLE - 1.2, 1.5, 1, [RAMPS.stone[1]], { turn: turn / 2 }),
});
/** The air that it takes with it. */
const wake = (size: number, shade: number): Pose => ({
  body: blank().ball(MIDDLE, MIDDLE, size, size * 0.8, [RAMPS.ash[shade]]),
});
/** It breaks in lumps, after a flash. */
const landing = (t: number): Pose => {
  const body = burst(blank(), MIDDLE, MIDDLE + HIGH - 2, t, {
    angles: around(7, 0.4),
    reach: 9,
    flat: 0.55,
    rise: 4,
    fall: 2,
    size: 2.5,
    ramp: STONE,
  });
  return { body: t < 0.3 ? star(body, MIDDLE, MIDDLE + 2, 5, RAMPS.linen[4], 2) : body };
};

/** On somebody: the flash of the blow, and a ring of dust that opens low while the lumps fall. */
const dust = (t: number): Pose => {
  const body = blank();
  around(9, 0.05).forEach((turn, i) => {
    const angle = turn * Math.PI * 2,
      far = 4 + 7 * (1 - (1 - t) ** 2),
      r = 3 * (1 - t * 0.8) * (i % 2 ? 0.7 : 1);
    body.ball(
      MIDDLE + Math.cos(angle) * far,
      MIDDLE + Math.sin(angle) * far * 0.6 - t * 2,
      r,
      r * 0.85,
      STONE.slice(1),
    );
  });
  return { body: t < 0.3 ? star(body, MIDDLE, MIDDLE, 8, RAMPS.linen[4], 3) : body };
};
const chip = (r: number): Pose[] => [{ body: blank().ball(MIDDLE, MIDDLE, r, r * 0.8, STONE) }];

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE + 6 },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    stone: film(cycle(4, stone), { ticks: 1.5, loop: true }),
    wake: film([wake(2, 3)], { ticks: 1, outline: false }),
    wakeThin: film([wake(1.2, 2)], { ticks: 1, outline: false }),
    lands: film([0.1, 0.35, 0.6, 0.85].map(dust), { ticks: [2, 2, 2.5, 3], outline: false }),
    chip: film(chip(2), { ticks: 1 }),
    bit: film(chip(1.3), { ticks: 1 }),
    spent: film([0.15, 0.45, 0.8].map(landing), { ticks: [1.5, 2, 2.5] }),
  },
} satisfies EntityDrawing;
