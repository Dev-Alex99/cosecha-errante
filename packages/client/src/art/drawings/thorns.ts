import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, cycle, film, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// The bramble around a plant that was watered to grow wild, and the same as a collar once it has woken up. Purple and
// with pale points: that of patience is straw, and what is ripe is of the colour of its crop.

const { tick: STEM, blossom: ROSE, linen: POINT } = RAMPS;

interface Bramble {
  /** Middle, radius to the sides and how flat. */
  y: number;
  rx: number;
  ry: number;
  /** How much of its way around it has gone, from 0 to 1. */
  round?: number;
  /** Pixels that it is pushed outwards, and of its thorns. */
  push?: number;
  thorn?: number;
}
const COUNT = 11;

/** One half of it, with its thorns outwards: the one in front of the plant or the one behind. */
function half(front: boolean, { y, rx, ry, round = 1, push = 0, thorn = 4 }: Bramble): Sketch {
  const sketch = blank();
  const place = (turn: number, out = 0): [number, number] => {
    const angle = turn * Math.PI * 2;
    return [
      X + Math.cos(angle) * (rx + push + out),
      Y - y + Math.sin(angle) * (ry + (push + out) * 0.6) - Math.abs(Math.sin(turn * Math.PI * 9)) * 1.6,
    ];
  };
  const ours = (turn: number): boolean => Math.sin(turn * Math.PI * 2) >= -0.05 === front;
  const steps = 40;
  for (let i = 0; i < steps * round; i++)
    if (ours(i / steps)) sketch.ball(...place(i / steps), 1.6, 1.5, STEM.slice(1, 4));
  for (const [i, turn] of around(COUNT, 0.02).entries()) {
    if (!ours(turn) || turn > round) continue;
    const up = i % 2 ? 1.5 : -1;
    const [tx, ty] = place(turn, thorn);
    sketch.tube([place(turn), [tx, ty - up]], [1.3, 0.5], [STEM[3], POINT[3], POINT[4]]);
  }
  return sketch;
}
const bramble = (how: Bramble): Pose => ({ ground: half(false, how).contour(INK), body: half(true, how) });

/** Around its plot, as wide as the wicker of patience and over it. */
const PLOT = { y: 3, rx: 11.5, ry: 5 };
/** As a collar, only what is in front: its body covers the rest. */
const collar = (how: Bramble): ReturnType<typeof film> =>
  film(
    cycle(4, (turn) => ({ body: half(true, { ...how, push: wave(turn) * 0.5 }) })),
    { ticks: 4, loop: true },
  );

function falls(t: number): Pose {
  const body = blank();
  burst(body, X, Y - 3, t, {
    angles: around(9, 0.05),
    reach: 17,
    flat: 0.6,
    rise: 6,
    size: 2.6,
    ramp: STEM.slice(1, 4),
  });
  burst(body, X, Y - 4, t, { angles: around(5, 0.1), reach: 12, rise: 9, size: 1.6, ramp: ROSE.slice(1, 4) });
  return { body };
}

export default {
  pack: 'crafts',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    grows: film(
      [0.25, 0.5, 0.75, 1].map((round) => bramble({ ...PLOT, round, thorn: 1 + round * 3 })),
      { ticks: [2, 2, 2, 3] },
    ),
    still: film([bramble(PLOT)], { ticks: 1 }),
    /** The plant wants to come out: its thorns grow. */
    bristles: film(
      cycle(4, (turn) => bramble({ ...PLOT, push: wave(turn) * 1.2, thorn: 5.5 + wave(turn + 0.25) })),
      { ticks: 3, loop: true },
    ),
    falls: film([0.15, 0.45, 0.75, 0.95].map(falls), { ticks: [2, 3, 3, 3] }),
    /** On each awakened plant, where it is narrower. */
    corn: collar({ y: 10, rx: 10, ry: 4 }),
    chili: collar({ y: 10, rx: 9, ry: 3.6 }),
    pumpkin: collar({ y: 7, rx: 17, ry: 5.5, thorn: 5 }),
    /** Between its roots and its layers, which are fewer and fewer. */
    onion: collar({ y: 9, rx: 11, ry: 4 }),
  },
} satisfies EntityDrawing;
