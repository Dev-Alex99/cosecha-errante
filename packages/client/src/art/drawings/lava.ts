import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS, type Color } from '../palette.ts';
import { cycle, film, wave, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { cell, clamp, dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The lava that the Rescoldo calls: the ground that swells and cracks, the pool that comes up and its crust when it cools
// down. All of them as wide as what they burn.

/** Over the pool there is room for what jumps out of it. */
const SIZE = { width: 104, height: 78 },
  FEET = { x: 52, y: 50 };
/** Half of what burns, in pixels: `LAVA` in shared. */
const [RX, RY] = [44, 21];
const { lava: LAVA, basalt: BASALT, ash: ASH } = RAMPS;

/** How far from the middle a pixel is, from 0 to 1 at the shore. */
const far = (x: number, y: number): number => Math.hypot((x + 0.5 - FEET.x) / RX, (y + 0.5 - FEET.y) / RY);
const shore = (x: number, y: number): number => far(x, y) + (noise(x, y * 2, 7) - 0.5) * 0.12;
/** The plates that the ground breaks into: the same ones when it opens and when the lava goes hard. */
const plate = (x: number, y: number) => cell(x - FEET.x, (y - FEET.y) * 1.9, 13, 44);

/** Every pixel around it that has a colour. */
function paint(color: (x: number, y: number) => Color | null): Sketch {
  const sketch = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const one = color(x, y);
      if (one) sketch.dot(x, y, one);
    }
  return sketch;
}

/** Drops that go up from somewhere in it and fall back. `turn`: from 0 to 1, over and over. */
function jumps(on: Sketch, turn: number, count: number, high: number): Sketch {
  for (let i = 0; i < count; i++) {
    const t = (turn + dice(i, 3)) % 1;
    const [a, r] = [dice(i, 4) * Math.PI * 2, 0.2 + dice(i, 5) * 0.55];
    const [x, y] = [FEET.x + Math.cos(a) * r * RX, FEET.y + Math.sin(a) * r * RY];
    const size = (2.6 - t * 1.6) * (0.6 + dice(i, 6) * 0.6);
    on.ball(x + (dice(i, 7) - 0.5) * 14 * t, y - Math.sin(t * Math.PI) * high * (0.5 + dice(i, 8) * 0.5), size, size, [
      LAVA[2],
      LAVA[4],
    ]);
  }
  return on;
}

/**
 * `t`: how close it is to opening, from 0 to 1. The line around it says from the start how far it will get, and the plates
 * go up one by one, from the middle, with more fire under them each time.
 */
function swells(t: number, turn: number): Pose {
  const lifted = (x: number, y: number): boolean => {
    const { sx, sy } = plate(x, y);
    return Math.hypot(sx / RX, sy / 1.9 / RY) < 0.12 + t * 0.95;
  };
  const glow = paint((x, y) => {
    const d = far(x, y);
    if (d > 1) return null;
    if (d > 0.945) return SIGNS.dangerEdge;
    if (d > 0.885) return SIGNS.danger;
    if (!lifted(x, y)) return plate(x, y).gap < 0.6 ? LAVA[0] : null;
    const { gap } = plate(x, y);
    const wide = 0.9 + t * 1.7 + wave(turn) * 0.25;
    return gap < wide * 0.5 ? LAVA[4] : gap < wide ? LAVA[3] : gap < wide + 0.9 ? LAVA[2] : null;
  });
  const body = paint((x, y) => {
    if (far(x, y) > 0.885 || !lifted(x, y)) return null;
    const { id, sx, sy } = plate(x, y);
    // The side of each plate that looks up takes the light.
    const above = plate(x, y - 1);
    return above.sx !== sx || above.sy !== sy ? ASH[1] : BASALT[id > 0.5 ? 2 : 1];
  });
  return { body, glow: t > 0.6 ? jumps(glow, turn, 5, 14 * t) : glow };
}

/** The moment it opens: a crown of lava, and then the pool. */
function opens(t: number): Pose {
  const { body, glow } = pool(t * 0.3);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const [x, y] = [FEET.x + Math.cos(a) * RX * 0.8, FEET.y + Math.sin(a) * RY * 0.8];
    const tall = (14 + dice(i, 21) * 14) * Math.sin(Math.PI * (0.25 + t * 0.7)),
      wide = 3.2 * (1 - t * 0.6);
    // A tongue that gets thinner, and lets go of a drop.
    for (let j = 0; j < 7; j++) {
      const up = j / 6,
        size = wide * (1 - up * 0.75);
      glow.ball(x + Math.cos(a) * 9 * up * up, y - tall * up, size, size, [LAVA[(i + j) % 3 ? 4 : 3]]);
    }
    if (i % 2) glow.ball(x + Math.cos(a) * 14, y - tall * 1.2, 1.4, 1.4, [LAVA[3]]);
  }
  return { body, glow };
}

/** It goes on moving, with some plates that float on it, and it is brightest at the shore. */
function pool(turn: number): Required<Pick<Pose, 'body' | 'glow'>> {
  const hot = (x: number, y: number) =>
    noise(x + wave(turn) * 5 + 30, y * 2 + wave(turn + 0.25) * 4 + 30, 11) * 0.75 +
    noise(x + 80, y * 2 - wave(turn) * 3, 5) * 0.25;
  const floats = (x: number, y: number): boolean => {
    const { id, gap } = plate(x - Math.round(wave(turn) * 1.5), y);
    return id > 0.72 && gap > 2.1 && shore(x, y) < 0.8;
  };
  const body = paint((x, y) => {
    const d = shore(x, y);
    if (d > 1) return null;
    if (d > 0.93) return BASALT[0];
    if (floats(x, y)) return floats(x, y - 1) ? BASALT[1] : ASH[0];
    return LAVA[1];
  });
  const glow = paint((x, y) => {
    const d = shore(x, y);
    if (d > 0.93 || floats(x, y)) return null;
    if (d > 0.85) return LAVA[4];
    const much = hot(x, y);
    return much > 0.6 ? LAVA[3] : much > 0.4 ? LAVA[2] : LAVA[1];
  });
  return { body, glow };
}

/** Its plates close over the fire, which is seen between them less and less, and then the ground takes them. */
function cools(t: number): Pose {
  const wide = 1.9 * (1 - t);
  const body = paint((x, y) => {
    if (shore(x, y) > 1 - t * 0.25) return null;
    const { id, gap } = plate(x, y);
    // One plate after another.
    if (t > 0.6 && id < (t - 0.6) * 2.6) return null;
    return gap < 0.8 ? BASALT[0] : BASALT[id > 0.5 ? 2 : 1];
  });
  const glow = paint((x, y) => {
    if (shore(x, y) > 0.95 - t * 0.25) return null;
    const { gap } = plate(x, y);
    return gap < wide * 0.5 ? LAVA[t < 0.4 ? 3 : 2] : gap < wide ? LAVA[t < 0.4 ? 2 : 1] : null;
  });
  return { body, glow };
}

export default {
  pack: 'ember',
  size: SIZE,
  feet: FEET,
  clips: {
    // The first one: until it arrives, its shape is seen in its place.
    pool: film(
      cycle(6, (turn) => {
        const { body, glow } = pool(turn);
        return { body, glow: jumps(glow, turn, 6, 17) };
      }),
      { ticks: 5, loop: true },
    ),
    // As long as the warning lasts: `LAVA.warns`.
    swell: film(
      [
        swells(0, 0),
        ...Array.from({ length: 9 }, (_, i) => swells(clamp((i + 1) / 8), (i % 3) / 3)),
        opens(0),
        opens(0.5),
        opens(1),
      ],
      { ticks: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 2, 2, 3], impact: 10 },
    ),
    cools: film([0.1, 0.35, 0.6, 0.75, 0.9].map(cools), { ticks: [5, 6, 7, 5, 5] }),
  },
} satisfies EntityDrawing;
