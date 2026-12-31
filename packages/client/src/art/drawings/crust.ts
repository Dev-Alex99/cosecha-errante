import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The ice under the hooves of the White Hunger: what breaks when all of its weight falls, and what stays white behind it.

const { snow: SNOW, ice: ICE } = RAMPS;
const SIZE = { width: 156, height: 112 },
  FEET = { x: 78, y: 58 };
/** Seen from above, as the ring that warns of it, but a bit from the side. */
const FLAT = 0.68;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const RAYS = 11;

/** Cracks from the middle, each one to one side and to the other. Some split, and some meet: it breaks in plates. */
function cracks(on: Sketch, long: number, wide: number, color: Color, dy = 0): Sketch {
  const at = (ray: number, part: number): [number, number] => {
    const turn = ((ray + 0.5 + (dice(Math.floor(ray) % RAYS, 1) - 0.5) * 0.7) / RAYS) * Math.PI * 2;
    const far = (50 + dice(ray % RAYS, 2) * 20) * long * part;
    const aside = (dice(ray % RAYS, Math.round(part * 10) + 3) - 0.5) * 0.36;
    return [FEET.x + Math.cos(turn + aside) * far, FEET.y + dy + Math.sin(turn + aside) * far * FLAT];
  };
  for (let ray = 0; ray < RAYS; ray++) {
    const corners = [0.05, 0.3, 0.5, 0.75, 1].map((part) => at(ray, part));
    for (let n = 1; n < corners.length; n++)
      on.tube([corners[n - 1], corners[n]], [wide * (1.1 - n * 0.2), wide * (0.9 - n * 0.2)], [color]);
    // Some of them split, and some plates come loose.
    if (ray % 3 === 0) on.tube([at(ray, 0.3), at(ray + 0.5, 0.75)], [wide * 0.6, wide * 0.2], [color]);
    if (dice(ray, 21) < 0.42) on.tube([at(ray, 0.5), at(ray + 1, 0.75)], [wide * 0.5, wide * 0.3], [color]);
  }
  return on;
}

/** Blades that come up where the blow gets to, and lean out. `tall`: from 0 to 1. */
function blades(on: Sketch, tall: number): Sketch {
  const MANY = 22;
  const all = Array.from({ length: MANY }, (_, i) => ((i + dice(i, 31) * 0.6) / MANY) * Math.PI * 2);
  // Those that are closer go in front.
  for (const [i, a] of [...all.entries()].toSorted(([, p], [, q]) => Math.sin(p) - Math.sin(q))) {
    const [x, y] = [FEET.x + Math.cos(a) * 62, FEET.y + Math.sin(a) * 62 * FLAT];
    const high = (8 + dice(i, 32) * 11) * tall,
      out = Math.cos(a) * high * 0.5,
      wide = 1.6 + dice(i, 33) * 1.8;
    if (high < 2) continue;
    const top: [number, number] = [x + out, y - high];
    on.poly(
      [
        [x - wide - 1, y + 1],
        [top[0], top[1] - 1.5],
        [x + wide + 1, y + 1],
        [x, y + 2.4],
      ],
      INK,
    )
      .poly([[x - wide, y], top, [x + 0.4, y + 1.4]], ICE[4])
      .poly([[x + 0.2, y + 1.4], top, [x + wide, y]], ICE[2]);
  }
  return on;
}
/** How far it has got, how open it is and how tall its blades are. */
const breaks = (long: number, wide: number, tall: number): Pose => {
  const ground = cracks(blank(), long, wide + 1.2, SNOW[4], -1);
  cracks(ground, long, wide, ICE[0]);
  if (wide > 1.4) cracks(ground, long * 0.8, wide * 0.4, INK);
  // The light that it keeps gets out for a moment: at night, the rest is not seen.
  const glow = blank();
  if (wide > 1) cracks(glow, long * (0.5 + wide * 0.17), wide * 0.36, wide > 2 ? ICE[4] : ICE[2]);
  return { ground, body: blades(blank(), tall), glow };
};

/** A star of frost, of which less is left each time. */
const print = (left: number): Pose => {
  const ground = blank();
  for (let y = 40; y < 76; y++)
    for (let x = 40; x < 116; x++) {
      const [dx, dy] = [x + 0.5 - FEET.x, (y + 0.5 - FEET.y) / 0.42];
      const a = Math.atan2(dy, dx),
        far = Math.hypot(dx, dy) / 30;
      const edge = 0.5 + Math.abs(Math.cos(a * 3)) ** 3 * 0.5 + (noise(x + 20, y * 2 + 20, 4) - 0.5) * 0.3;
      if (far > edge * (0.55 + left * 0.45) || noise(x + 70, y * 2 + 70, 3) > left * 1.2) continue;
      ground.dot(x, y, far > edge * 0.8 ? SNOW[4] : far < 0.26 ? ICE[1] : (x + y) % 2 ? ICE[2] : ICE[3]);
    }
  return { ground };
};

export default {
  pack: 'hunger',
  size: SIZE,
  feet: FEET,
  clips: {
    breaks: film(
      [
        breaks(0.55, 3, 0.4),
        breaks(1, 2.8, 1.15),
        breaks(1, 2.4, 1),
        breaks(1, 1.8, 0.8),
        breaks(1, 1.2, 0.4),
        breaks(0.96, 0.6, 0),
      ],
      { ticks: [2, 4, 9, 9, 8, 12], outline: false },
    ),
    // What stays white where one of its hooves has been.
    print: film([1, 0.8, 0.6, 0.35].map(print), { ticks: [40, 18, 16, 16], outline: false }),
  },
} satisfies EntityDrawing;
