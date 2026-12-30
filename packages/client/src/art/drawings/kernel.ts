import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { around, burst, cycle, film, star, wave, type Pose } from '../parts.ts';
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

/** Tempered: bigger, with a white edge that goes around it and shines at night. */
function hard(turn: number): Pose {
  const angle = turn * Math.PI * 2;
  const body = blank().ball(MIDDLE, MIDDLE, 4, 3.3, RAMPS.corn.slice(2), { turn: turn / 2 });
  const glow = blank().ball(MIDDLE - 0.3, MIDDLE - 0.3, 2.2, 1.8, RAMPS.corn.slice(3), { turn: turn / 2 });
  star(glow, MIDDLE + Math.round(Math.cos(angle) * 2), MIDDLE + Math.round(Math.sin(angle) * 1.6), 1, SIGNS.spark);
  return { body, glow };
}
/** What it leaves behind, thinner and thinner. */
const trail = (size: number, shade: number): Pose => ({
  glow: blank().ball(MIDDLE, MIDDLE, size, size, [RAMPS.corn[shade]]),
});
/** It comes out: a flash with its rays, and a ring of husk that opens and falls apart. */
function crack(frame: number): Pose {
  const at = MIDDLE - HIGH;
  if (frame === 0) return { glow: star(star(blank(), MIDDLE, at, 7, RAMPS.corn[4], 3), MIDDLE, at, 4, SIGNS.spark, 2) };
  const t = frame === 1 ? 0.35 : 0.8;
  return {
    glow: burst(blank(), MIDDLE, at, t, {
      angles: around(8, 0.06),
      reach: 10,
      size: 1.5,
      ramp: frame === 1 ? RAMPS.corn.slice(3) : RAMPS.corn.slice(1, 4),
    }),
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
    hard: film(cycle(4, hard), { ticks: 1, loop: true }),
    tail: film([trail(2.4, 3)], { ticks: 1, outline: false }),
    tailThin: film([trail(1.7, 2)], { ticks: 1, outline: false }),
    tailEnd: film([trail(1.1, 2)], { ticks: 1, outline: false }),
    chip: film([{ body: blank().ball(MIDDLE, MIDDLE, 1.6, 1.2, RAMPS.corn.slice(1, 4)) }], { ticks: 1 }),
    through: film([0, 1, 2].map(crack), { ticks: [1, 2, 3], outline: false }),
    threat: film(cycle(4, threat), { ticks: 2, loop: true }),
    threatSpent: film(crumbs([SIGNS.danger, SIGNS.dangerEdge], 2.2), { ticks: [2, 2, 3] }),
  },
} satisfies EntityDrawing;
