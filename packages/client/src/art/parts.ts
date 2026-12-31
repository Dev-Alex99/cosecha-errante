import type { ClipDrawing } from './drawing.ts';
import { RAMPS, SHADOW, SIGNS, type Color, type Ramp } from './palette.ts';
import { Sketch } from './sketch.ts';

// What several drawings share. Like the brush, it only runs when `pnpm arte` packs them.

/** One frame, with as many layers as it needs. */
export interface Pose {
  ground?: Sketch;
  body?: Sketch;
  glow?: Sketch;
}
/** The same of a body in two parts, so that several frames can share the one below. */
export interface Halves extends Pose {
  legs?: Sketch;
}

/** A clip out of its poses. Where one has nothing in a layer that another has, nothing is seen. */
export function film(
  poses: readonly Halves[],
  times: Omit<ClipDrawing, 'ground' | 'legs' | 'body' | 'team' | 'glow'>,
): ClipDrawing {
  const [{ width, height }] = poses.flatMap(({ ground, legs, body, glow }) =>
    [ground, legs, body, glow].filter((s) => s !== undefined),
  );
  const layers = (['ground', 'legs', 'body', 'glow'] as const).flatMap((layer) =>
    poses.some((pose) => pose[layer])
      ? [[layer, poses.map((pose) => pose[layer] ?? new Sketch(width, height))] as const]
      : [],
  );
  return { ...times, ...Object.fromEntries(layers) };
}

/** The same thing `count` times, each one a bit further into a cycle that ends where it starts. */
export const cycle = (count: number, pose: (turn: number, frame: number) => Pose): Pose[] =>
  Array.from({ length: count }, (_, i) => pose(i / count, i));

/** From -1 to 1 and back, once in each turn. */
export const wave = (turn: number): number => Math.sin(turn * Math.PI * 2);

export const shadow = (sketch: Sketch, x: number, y: number, rx: number, ry = rx * 0.36): Sketch =>
  sketch.ball(x, y, rx, ry, [SHADOW]);

/** All of it in one colour: the first moment of a blow. */
export const flashed = (sketch: Sketch): Sketch => sketch.repaint(() => SIGNS.flash);

/** Without what is under the ground. */
export const buried = (sketch: Sketch, ground: number): Sketch =>
  sketch.repaint((color, _, y) => (y >= ground ? null : color));

/** On its way out of the soil, that many pixels under its place. */
export function risen({ ground, body, glow }: Pose, under: number, soil: number, blank: () => Sketch): Pose {
  const out = (sketch?: Sketch): Sketch => buried(sketch ? blank().add(sketch, 0, under) : blank(), soil);
  return { ground: under < 6 ? ground : undefined, body: out(body), glow: out(glow) };
}

/** A star of four points, with its centre on a pixel. */
export function star(sketch: Sketch, x: number, y: number, long: number, color: Color, thick = 0): Sketch {
  for (let i = -long; i <= long; i++) {
    const wide = Math.max(0, Math.round(thick * (1 - Math.abs(i) / Math.max(1, long))));
    for (let j = -wide; j <= wide; j++) sketch.dot(x + i, y + j, color).dot(x + j, y + i, color);
  }
  return sketch;
}

/** A blow on a body: a star, and then what is left of it around. It goes over whatever that body is doing. */
export const sparks = (blank: () => Sketch, x: number, y: number, long: number): Pose[] => [
  { glow: star(star(blank(), x, y, long, SIGNS.flash, 4), x, y, long >> 1, SIGNS.spark, 2) },
  {
    glow: around(8).reduce((glow, turn) => {
      const [dx, dy] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
      return glow.rect(x + dx * long, y + dy * long, 2, 2, SIGNS.flash);
    }, blank()),
  },
];

/** Its eyes are part of the body in what happens to it when it no longer looks. */
export const whole = ({ ground, body, glow }: Pose): Pose => ({ ground, body: glow ? body!.add(glow) : body });

/** The first moment of a death: all of it in one colour. */
export function struckDown(pose: Pose): Pose {
  const { ground, body } = whole(pose);
  return { ground, body: flashed(body!) };
}

/** Something that flies off in pieces. */
export interface Burst {
  /** Of each piece, in turns from the right and downwards. */
  angles: readonly number[];
  /** How far they get, and how flat the circle is. */
  reach: number;
  flat?: number;
  /** Pixels that they fall by the end, and those that they rise halfway. */
  fall?: number;
  rise?: number;
  /** Radius of a piece when it leaves. By the end nothing is left. */
  size: number;
  ramp: Ramp;
}

/** The pieces at a moment between 0 and 1: fast at first, slower and smaller later. Some are bigger and go further. */
export function burst(sketch: Sketch, x: number, y: number, t: number, how: Burst): Sketch {
  const { angles, reach, flat = 0.8, fall = 0, rise = 0, size, ramp } = how;
  const out = 1 - (1 - t) ** 2;
  angles.forEach((angle, i) => {
    const far = reach * out * [1, 0.72, 0.88, 0.6][i % 4],
      r = size * (1 - t * 0.75) * [1, 0.7, 0.85][i % 3];
    const px = x + Math.cos(angle * Math.PI * 2) * far,
      py = y + Math.sin(angle * Math.PI * 2) * far * flat - rise * Math.sin(t * Math.PI) + fall * t * t;
    if (r < 0.75) sketch.dot(px, py, ramp[Math.min(ramp.length - 1, 1 + (i % 2))]);
    else sketch.ball(px, py, r, r, ramp);
  });
  return sketch;
}

export const around = (count: number, from = 0): number[] => Array.from({ length: count }, (_, i) => from + i / count);

/** Of a flower: the side in the shade, the one in the light and its middle. */
export type Petals = readonly [Color, Color, Color];
export const PETALS = {
  white: [RAMPS.linen[3], RAMPS.linen[4], RAMPS.straw[2]],
  pink: [RAMPS.locustWing[1], RAMPS.locustWing[2], RAMPS.straw[4]],
  gold: [RAMPS.straw[2], RAMPS.straw[4], RAMPS.silk[1]],
} as const satisfies Record<string, Petals>;

/** Seen from above. `open`: 0 is a bud, 1 is open and over it, wider than it will stay. */
export function blossom(sketch: Sketch, x: number, y: number, open: number, [shade, light, middle]: Petals): Sketch {
  if (open < 0.4) return sketch.rect(x, y, 1, 2, shade);
  if (open < 0.75) return sketch.rect(x - 1, y, 3, 2, shade).rect(x - 1, y - 1, 2, 2, light);
  const far = open > 1.05 ? 3 : 2;
  sketch.rect(x - far, y - 1, far * 2 + 1, 3, shade).rect(x - 1, y - far, 3, far * 2 + 1, shade);
  sketch
    .rect(x - far, y - 1, far + 1, 2, light)
    .rect(x - 1, y - far, 2, far + 1, light)
    .dot(x + 1, y - 1, light);
  // Between two petals, a bit of what is behind.
  return sketch.dot(x, y, middle);
}

const TONGUES = [
  [1, 0],
  [0.68, 1],
  [0.4, 3],
] as const;

/** A flame with its foot there. It leans to one side and to the other in each turn. */
export function flame(
  sketch: Sketch,
  x: number,
  y: number,
  tall: number,
  turn: number,
  ramp: Ramp = RAMPS.fire,
): Sketch {
  TONGUES.forEach(([size, step], i) => {
    const wide = tall * 0.34 * size,
      up = tall * size,
      lean = wave(turn + i * 0.12) * tall * 0.13;
    sketch.poly(
      [
        [x - wide * 0.8, y],
        [x - wide, y - up * 0.3],
        [x - wide * 0.35 + lean * 0.4, y - up * 0.55],
        [x + lean, y - up],
        [x + wide * 0.5 + lean * 0.4, y - up * 0.5],
        [x + wide, y - up * 0.3],
        [x + wide * 0.8, y],
      ],
      ramp[step],
    );
  });
  return sketch;
}

/** On fire: some flames of different sizes that do not beat at once, each at its place from the feet, and a spark over it. */
export function blaze(
  [width, height]: readonly [number, number],
  feet: { x: number; y: number },
  flames: readonly (readonly [x: number, up: number, tall: number])[],
): Pose[] {
  return cycle(4, (turn, frame) => {
    const glow = new Sketch(width, height);
    flames.forEach(([x, up, tall], i) =>
      flame(glow, feet.x + x, feet.y - up, tall * (1 + 0.18 * wave(turn + i * 0.37)), turn + i * 0.29),
    );
    const [x, up, tall] = flames[frame % flames.length];
    glow.rect(feet.x + x + (frame % 2 ? 2 : -2), feet.y - up - tall - 1 - (frame % 3), 1, 1, RAMPS.fire[2]);
    return { glow };
  });
}
