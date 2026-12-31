import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, wave, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { Sketch } from '../sketch.ts';

// The lava that the Rescoldo calls: the ground that swells and cracks, and the pool that comes up. Both as wide as what
// they burn. Until the second part of issue #162 draws it for good.

const SIZE = { width: 100, height: 52 },
  FEET = { x: 50, y: 26 };
/** Half of what burns, in pixels: `LAVA` in shared. */
const [RX, RY] = [44, 21];
const { lava: LAVA, basalt: BASALT } = RAMPS;

/** How far from the middle a pixel is, from 0 to 1 at the shore, which is a bit uneven. */
const far = (x: number, y: number): number => Math.hypot((x + 0.5 - FEET.x) / RX, (y + 0.5 - FEET.y) / RY);

/** What is left of it: a dark crust, with less fire in it each time. */
function cools(t: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const d = far(x, y) + (noise(x, y * 2, 7) - 0.5) * 0.12;
      if (d > 1 - t * 0.3) continue;
      const crack = Math.abs(noise(x + 40, y * 1.8 + 60, 9) - 0.5);
      if (crack < 0.09 * (1 - t)) body.dot(x, y, LAVA[1]);
      else if (t < 0.5 || (x + y) % 2 === 0) body.dot(x, y, BASALT[crack < 0.2 ? 0 : 1]);
    }
  return { body };
}

/** `t`: how close it is to opening, from 0 to 1. The pale line around it says how far it will get. */
function swells(t: number): Pose {
  const glow = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const d = far(x, y);
      if (d > 1) continue;
      const crack = Math.abs(noise(x + 40, y * 1.8 + 60, 9) - 0.5);
      if (d > 0.955) glow.dot(x, y, SIGNS.dangerEdge);
      else if (d > 0.9) glow.dot(x, y, SIGNS.danger);
      else if (crack < 0.025 + t * 0.07 && d < 0.25 + t * 0.75) glow.dot(x, y, LAVA[crack < 0.02 + t * 0.02 ? 3 : 2]);
      else if (d < t * 0.9 && (x + y) % 2 === 0) glow.dot(x, y, LAVA[0]);
    }
  return { body: glow };
}

function pool(turn: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const d = far(x, y) + (noise(x, y * 2, 7) - 0.5) * 0.12;
      if (d > 1) continue;
      if (d > 0.93) body.dot(x, y, BASALT[0]);
      else if (d > 0.85) body.dot(x, y, LAVA[4]);
      else {
        const hot = noise(x + wave(turn) * 5 + 30, y * 2 + wave(turn + 0.25) * 4 + 30, 11);
        body.dot(x, y, LAVA[hot > 0.62 ? 3 : hot > 0.36 ? 2 : 1]);
      }
    }
  return { body };
}

export default {
  pack: 'ember',
  provisional: true,
  size: SIZE,
  feet: FEET,
  clips: {
    // The first one: until it arrives, its shape is seen in its place.
    pool: film(cycle(4, pool), { ticks: 6, loop: true }),
    // As long as the warning lasts: `LAVA.warns`.
    swell: film([0, 0.25, 0.5, 0.75, 1, 1].map(swells), { ticks: 18, impact: 5 }),
    cools: film([0.1, 0.4, 0.8].map(cools), { ticks: [6, 8, 8] }),
  },
} satisfies EntityDrawing;
