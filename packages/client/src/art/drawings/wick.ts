import type { EntityDrawing } from '../drawing.ts';
import { blast } from '../blast.ts';
import { carve, gourd } from '../gourd.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, cycle, film, flame, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The pumpkin with a wick, held by its middle: carved, in the air and on the ground, where a ring says how far it gets.

/** What it reaches: BOMB.radius times what the upgrade says. */
const REACH = 67;
const SIDE = 2 * REACH + 22;
const MIDDLE = SIDE / 2;
const { fire: FIRE, straw: CORD } = RAMPS;
/**
 * Of the ring that says what it reaches: what of it has burnt and what has not. It is of the team, so it cannot look like
 * the lines of the blow of an enemy: `pnpm luz` measures how far it is from them.
 */
export const RING = { lit: CORD[3], unlit: RAMPS.soil[4] } as const;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** It turns over in the air with its wick lit. Its shadow says where it is. */
function thrown(turn: number): Pose {
  const angle = turn * Math.PI * 2;
  const [x, y] = [MIDDLE + Math.sin(angle) * 9, MIDDLE - Math.cos(angle) * 9];
  return {
    ground: shadow(blank(), MIDDLE, MIDDLE, 6),
    body: gourd(blank(), { x: MIDDLE, y: MIDDLE, rx: 7.6, ry: 6.4, rolled: turn, stem: null }).tube(
      [
        [MIDDLE + Math.sin(angle) * 5, MIDDLE - Math.cos(angle) * 5],
        [x, y],
      ],
      [1.1, 0.8],
      CORD.slice(1),
    ),
    glow: star(flame(blank(), x, y + 1, 6, turn * 2), x, y, 2, SIGNS.spark),
  };
}

/** How many times it is drawn while its wick burns: it lasts as long as that of the rules, 21 ticks. */
const BURNS = 12;
/** `left`: what there is of the wick, from 1 to 0. Near the end it swells and its light flickers. */
function lying(frame: number): Pose {
  const left = 1 - frame / (BURNS - 1),
    late = left < 0.35,
    swell = late ? (frame % 2 ? 1.12 : 1.02) : 1 + wave(frame / 4) * 0.02;
  const y = MIDDLE - 5,
    top = y - 7.6 * swell;
  const body = gourd(blank(), { x: MIDDLE, y, rx: 10.5 * swell, ry: 8.6 * swell, stem: null }),
    glow = blank();
  carve(body, glow, {
    x: MIDDLE,
    y: y + 0.4,
    size: 0.72 * swell,
    mouth: late ? 0.9 : 0.35,
    eyes: late && frame % 2 ? SIGNS.spark : FIRE[3],
    fire: FIRE[late && frame % 2 ? 3 : 2],
  });
  const tip: [number, number] = [MIDDLE + 7 * left, top - 1 - 7 * left ** 0.7];
  body.tube([[MIDDLE, top + 1], [MIDDLE + 1.5 * left, top - 4 * left], tip], [1.4, 1.2, 1], CORD.slice(1), {
    edge: INK,
  });
  star(flame(glow, tip[0], tip[1] + 1, late ? 9 : 6, frame * 0.37), tip[0], tip[1], frame % 2 ? 3 : 2, SIGNS.spark);
  // What it reaches: strokes around, that light up as the wick burns.
  const ground = shadow(blank(), MIDDLE, MIDDLE, 12),
    lit = Math.round((1 - left) * 24);
  around(24).forEach((turn, i) => {
    for (const step of [-0.35, 0, 0.35]) {
      const angle = (turn + step / 24) * Math.PI * 2;
      const [px, py] = [MIDDLE + Math.cos(angle) * REACH, MIDDLE + Math.sin(angle) * REACH];
      (i < lit ? glow : ground).rect(px - 1, py - 1, 2, 2, i < lit ? RING.lit : RING.unlit);
    }
  });
  return { ground, body, glow };
}

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    fly: film(cycle(8, thrown), { ticks: 1.5, loop: true }),
    lies: film(
      Array.from({ length: BURNS + 1 }, (_, i) => lying(Math.min(i, BURNS - 1))),
      { ticks: [...Array.from({ length: BURNS }, () => 1.75), 1], impact: BURNS },
    ),
    boom: blast(SIDE, REACH),
  },
} satisfies EntityDrawing;
