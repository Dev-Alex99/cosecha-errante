import type { EntityDrawing } from '../drawing.ts';
import { CLOUD, MIST, mist } from '../mist.ts';
import { RAMPS } from '../palette.ts';
import { cycle, film, wave, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The tears of whoever has `WaterTears`: the same mist, thinner, over a pool that shines and in which something grows. What goes
// in front of whoever is in them is that of the usual ones.

const { width, height, x: X, y: Y } = CLOUD;
const { stream: WATER, ice: ICE, leaf: LEAF } = RAMPS;
/** How much less mist there is over it, or the water would not be seen. */
const THIN = 0.62;

/** The water, without a line around it: what hurts has one. `left`: how much of it the ground has not drunk. */
function pool(ground: Sketch, turn: number, left: number): void {
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [dx, dy] = [(x + 0.5 - X) / MIST.rx, (y + 0.5 - Y) / MIST.ry];
      const edge = 0.94 * left - noise(x + 20, y * 1.6 + 60, 11) * 0.34,
        d = Math.hypot(dx, dy);
      if (d > edge) continue;
      // It shines in strips that go along it, and on the side from which the light comes.
      const shine = noise(x * 0.5 + wave(turn) * 4, y * 2.2, 6);
      ground.dot(x, y, d > edge - 0.07 ? WATER[1] : shine > 0.72 ? ICE[2] : shine > 0.6 ? WATER[3] : WATER[2]);
    }
}

/** Two leaves on a stem, that come out of the water one after another. */
function sprouts(body: Sketch, turn: number, left: number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + dice(i, 51) * 0.5,
      far = 0.5 + dice(i, 53) * 0.3;
    const x = Math.round(X + Math.cos(a) * MIST.rx * far),
      y = Math.round(Y + Math.sin(a) * MIST.ry * far),
      tall = Math.round((4 + dice(i, 57) * 3 + wave(turn + dice(i, 59)) * 0.8) * Math.min(1, left * 1.6));
    if (tall < 2) continue;
    body
      .rect(x, y - tall, 1, tall, LEAF[1])
      .rect(x - 2, y - tall - 1, 2, 1, LEAF[3])
      .rect(x + 1, y - tall - 2, 2, 1, LEAF[4])
      .dot(x - 2, y - tall - 2, LEAF[3])
      .dot(x + 2, y - tall - 3, LEAF[4]);
  }
}

function soaked(turn: number, left = 1): Pose {
  const { ground, body } = mist(turn, left * THIN),
    water = new Sketch(width, height);
  pool(water, turn, 0.55 + left * 0.45);
  sprouts(body!, turn, left);
  return { ground: water.add(ground!), body };
}

const LAST = [0.85, 0.65, 0.45, 0.25, 0.1] as const;

export default {
  pack: 'crafts',
  size: { width, height },
  feet: { x: X, y: Y },
  clips: {
    rain: film(
      cycle(8, (turn) => soaked(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    lifts: film(
      LAST.map((left, i) => soaked((0.1 + i * 0.25) % 1, left)),
      { ticks: LAST.map(() => 6), impact: 4, outline: false },
    ),
  },
} satisfies EntityDrawing;
