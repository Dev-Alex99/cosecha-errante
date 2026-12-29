import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { around, burst, cycle, film, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What a cob fires, held by its middle: that of a player, of corn, and that of an awakened plant, of the colour of danger.

const SIDE = 24;
const MIDDLE = SIDE / 2;
/** A shot flies this much over the place where it is, and what is left of it is seen there. */
const HIGH = 5;
const blank = (): Sketch => new Sketch(SIDE, SIDE + 8);

/** It spins: its light goes around. */
function grain(turn: number): Pose {
  const angle = turn * Math.PI * 2;
  const body = blank().ball(MIDDLE, MIDDLE, 3, 2.5, RAMPS.corn.slice(1, 4), { turn: turn / 2 });
  body.rect(MIDDLE - 1 + Math.cos(angle) * 1.2, MIDDLE - 1 + Math.sin(angle), 1, 1, RAMPS.corn[4]);
  return { body };
}

/** It beats, and always has both colours: with one of them alone it is lost on the grass. */
function threat(turn: number): Pose {
  const r = 3.9 + wave(turn) * 0.45;
  return {
    body: blank()
      .ball(MIDDLE, MIDDLE, r, r, [SIGNS.danger])
      .ball(MIDDLE, MIDDLE, r - 1.6, r - 1.6, [SIGNS.dangerEdge]),
  };
}

const crumbs = (ramp: Ramp, size: number): Pose[] =>
  [0.15, 0.5, 0.85].map((t) => ({
    body: burst(blank(), MIDDLE, MIDDLE - HIGH, t, {
      angles: around(5, 0.08),
      reach: 8,
      flat: 0.6,
      fall: HIGH + 3,
      size,
      ramp,
    }),
  }));

export default {
  pack: 'start',
  size: { width: SIDE, height: SIDE + 8 },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    fly: film(cycle(4, grain), { ticks: 2, loop: true }),
    spent: film(crumbs(RAMPS.corn.slice(1), 1.8), { ticks: [2, 2, 3] }),
    threat: film(cycle(4, threat), { ticks: 2, loop: true }),
    threatSpent: film(crumbs([SIGNS.danger, SIGNS.dangerEdge], 2.2), { ticks: [2, 2, 3] }),
  },
} satisfies EntityDrawing;
