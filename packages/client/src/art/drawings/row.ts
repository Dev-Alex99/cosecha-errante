import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The grains of a tight cob, which go one behind the other: each one is pointed, and what it leaves joins it to the next.

const SIDE = 20;
const MIDDLE = SIDE / 2;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

const grain = (turn: number, frame: number): Pose => ({
  body: blank().ball(MIDDLE, MIDDLE, 3.6, 3.1, RAMPS.corn.slice(2), { turn: turn / 2 }),
  glow: star(
    blank().ball(MIDDLE - 0.3, MIDDLE - 0.3, 1.9, 1.7, RAMPS.corn.slice(3)),
    MIDDLE,
    MIDDLE,
    frame % 2 ? 2 : 1,
    SIGNS.spark,
  ),
});
const trail = (size: number, shade: number): Pose[] => [
  { glow: blank().ball(MIDDLE, MIDDLE, size, size, [RAMPS.corn[shade]]) },
];

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    grain: film(cycle(4, grain), { ticks: 1, loop: true }),
    wake: film(trail(2.7, 3), { ticks: 1, outline: false }),
    wakeThin: film(trail(2.1, 2), { ticks: 1, outline: false }),
    wakeEnd: film(trail(1.3, 1), { ticks: 1, outline: false }),
  },
} satisfies EntityDrawing;
