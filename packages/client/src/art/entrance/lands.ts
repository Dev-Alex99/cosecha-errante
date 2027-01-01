import { INK, RAMPS, type Color, type Ramp } from '../palette.ts';
import { noise } from '../pixels.ts';
import type { Sketch } from '../sketch.ts';
import { Pen, cell, clamp, dice, type P } from '../village/pen.ts';

// The three lands that the beast goes through, seen from beside it. Each one is another beast that lay down there: it is
// what is seen far away, asleep, with what has grown on it.

const pick = (ramp: Ramp, light: number): Color => ramp[clamp(Math.floor(light * ramp.length), 0, ramp.length - 1)];
const { basalt: BASALT, lava: LAVA, snow: SNOW, ice: ICE, spring: SPRING, woods: WOODS, blossom: PINK } = RAMPS;
const { locust: HAZE, grass: GRASS, root: ROOT, pine: PINE, stripe: DUSK } = RAMPS;

/** One that sleeps, from its tail to its nose. Its feet are where it meets the land. */
export const SLEEPER = { width: 520, height: 220 };
export const AT = { x: 240, y: 200 };

interface Asleep {
  /** From its shade to its light, all of them as far away as that. */
  ramp: Ramp;
  /** How high its back is there, over what it would be. */
  bumps: (x: number) => number;
  salt: number;
}
const HALF = 178;
const dome = (x: number): number => 112 * Math.max(0, 1 - Math.abs(x / HALF) ** 2.4) ** 0.6;

function asleep({ ramp, bumps, salt }: Asleep): Pen {
  const pen = new Pen(SLEEPER.width, SLEEPER.height, AT.x, AT.y);
  const dim = ramp.slice(0, 3);
  // Its tail, around it, and its head on the ground with its eye shut.
  pen.tube(
    [
      [-160, -14],
      [-206, -8],
      [-228, 2],
    ],
    [18, 11, 2],
    dim,
  );
  pen.ball(188, -40, 47, 40, ramp.slice(0, 4)).ball(226, -30, 36, 26, ramp.slice(0, 4), { bias: 0.05 });
  pen.tube(
    [
      [180, -72],
      [168, -96],
      [142, -104],
    ],
    [7, 1.5],
    ramp.slice(1),
  );
  pen.tube(
    [
      [196, -45],
      [208, -37],
      [221, -44],
    ],
    [1.6, 1.4],
    [ramp[0]],
  );
  pen.tube(
    [
      [260, -24],
      [238, -12],
      [212, -17],
    ],
    [1.3, 1],
    [ramp[0]],
  );
  pen.paint([-HALF, -150, HALF, 4], (x, y) => {
    const top = dome(x) + bumps(x),
      up = -y;
    if (up > top || up < -4) return null;
    const around = Math.asin(clamp(x / HALF, -1, 1)) / (Math.PI / 2);
    const [u, v] = [(around * 4 + 9.5) % 1, up / Math.max(1, top)];
    const seam = Math.min(u, 1 - u) < 0.045 || Math.abs(v - 0.44 - (0.5 - Math.abs(u * 2 - 1)) * 0.1) < 0.02;
    const light = 0.3 + v * 0.44 - around * 0.2 + (noise(x + 600 + salt, y + 300, 16) - 0.5) * 0.34;
    return pick(ramp, clamp(light - (seam && v < 0.8 ? 0.22 : 0), 0, 0.99));
  });
  return pen;
}

/** The one that fell asleep happy: a wood over its back, and what is left of the village of whoever came with it. */
export function woodBeast(lit: boolean): Sketch {
  const ramp: Ramp = [HAZE[1], '#5672a6', HAZE[2], '#83a3cf', '#a9c7e3'];
  const pen = asleep({ ramp, salt: 0, bumps: (x) => noise(x + 400, 4, 17) * 12 });
  const crown = (x: number, y: number, r: number): void => {
    for (const [dx, dy, k] of [
      [-0.8, 0.2, 0.72],
      [0.8, 0.25, 0.7],
      [0, -0.25, 1],
    ])
      pen.ball(x + dx * r, y + dy * r, r * k, r * k * 0.86, ramp.slice(1), { edge: ramp[1] });
  };
  for (let i = 0; i < 17; i++) {
    const x = -158 + i * 19.6 + dice(i, 1) * 8;
    if (x > -52 && x < 62) continue;
    crown(x, -dome(x) - 8 + dice(i, 2) * 6, 9 + dice(i, 3) * 7);
  }
  // A tower without its top, a gate, and walls that nobody has gone back to.
  const stone: Ramp = [HAZE[0], HAZE[1], '#5672a6', '#83a3cf'];
  const wall = (x: number, up: number, w: number, h: number): void => {
    const y = -dome(x + w / 2) + 6;
    pen.paint([x, y - h - 6, x + w, y + up], (px, py) => {
      const broken = noise(px * 3 + 90, 7, 11) * 9;
      if (py < y - h + broken - 5) return null;
      return px < x + w * 0.35 ? stone[2] : dice(px >> 2, py >> 1, 5) > 0.8 ? stone[2] : stone[1];
    });
  };
  wall(-34, 8, 19, 54);
  wall(-12, 8, 40, 20);
  wall(34, 8, 15, 34);
  pen
    .poly(
      [
        [-15, -dome(0) - 12],
        [8, -dome(0) - 34],
        [31, -dome(0) - 12],
      ],
      stone[1],
    )
    .poly(
      [
        [-15, -dome(0) - 12],
        [8, -dome(0) - 34],
        [6, -dome(0) - 12],
      ],
      stone[2],
    );
  const window: Color = lit ? RAMPS.straw[4] : stone[0];
  pen
    .rect(-27, -dome(-25) - 32, 3, 5, window)
    .rect(2, -dome(0) - 6, 3, 4, window)
    .rect(13, -dome(0) - 6, 3, 4, stone[0])
    .rect(40, -dome(41) - 13, 3, 4, window);
  return pen.on;
}

/** The one whose heart never went out. */
export function fireBeast(): Sketch {
  const ramp: Ramp = [BASALT[0], BASALT[1], BASALT[2], BASALT[3], BASALT[4]];
  const crater = (x: number): number =>
    46 * Math.max(0, 1 - Math.abs(x / 74)) ** 0.8 - 26 * Math.max(0, 1 - Math.abs(x / 20) ** 2);
  const pen = asleep({ ramp, salt: 70, bumps: (x) => crater(x) + noise(x + 400, 4, 13) * 7 });
  pen.ball(0, -dome(0) - 21, 19, 5, [LAVA[3]]).ball(0, -dome(0) - 22, 13, 3, [LAVA[4]]);
  // What runs down between its plates.
  for (const [i, path] of (
    [
      [
        [-8, -130],
        [-34, -92],
        [-26, -50],
        [-58, 0],
      ],
      [
        [9, -130],
        [30, -98],
        [22, -66],
        [64, -30],
        [70, 0],
      ],
      [
        [-24, -100],
        [-78, -78],
        [-112, -34],
        [-120, 0],
      ],
      [
        [34, -92],
        [96, -72],
        [128, -30],
      ],
    ] as P[][]
  ).entries()) {
    pen.tube(path, [3.4 - i * 0.4, 2.4 - i * 0.3], [LAVA[1]]).tube(path, [2 - i * 0.3, 1.2 - i * 0.2], [LAVA[2]]);
    if (i < 2) pen.tube(path, [0.8, 0.5], [LAVA[4]]);
  }
  return pen.on;
}

/** The one that the winter caught. */
export function iceBeast(): Sketch {
  const ramp: Ramp = [SNOW[0], SNOW[1], SNOW[2], SNOW[3], SNOW[4]];
  const pen = new Pen(SLEEPER.width, SLEEPER.height, AT.x, AT.y);
  const spike = (x: number, from: number, long: number, lean: number, wide: number): void => {
    const [tx, ty] = [x + lean, from - long];
    pen
      .poly(
        [
          [x - wide, from + 8],
          [tx, ty],
          [x + wide, from + 8],
        ],
        ICE[2],
      )
      .poly(
        [
          [x - wide, from + 8],
          [tx, ty],
          [x - wide * 0.1, from + 8],
        ],
        ICE[3],
      );
    pen.poly(
      [
        [x + wide * 0.4, from + 8],
        [tx, ty],
        [x + wide, from + 8],
      ],
      ICE[1],
    );
  };
  for (const [x, long, lean, wide] of [
    [-120, 34, -14, 8],
    [-84, 52, -14, 10],
    [-40, 62, -7, 12],
    [2, 76, 3, 14],
    [44, 58, 10, 12],
    [86, 46, 14, 10],
    [122, 30, 14, 8],
  ])
    spike(x, -dome(x) + 4, long, lean, wide);
  return pen.add(asleep({ ramp, salt: 140, bumps: (x) => noise(x + 400, 4, 40) * 9 })).on;
}

/** What stands between them and the way, in a strip that repeats. */
export const STRIP = { width: 384, height: 130 };
const strip = (): Pen => new Pen(STRIP.width, STRIP.height, 0, 118);
/** On both sides of the seam. */
const twice = (x: number, draw: (x: number) => void): void => {
  for (const at of [x, x - STRIP.width, x + STRIP.width]) if (at > -80 && at < STRIP.width + 80) draw(at);
};

export function grove(): Sketch {
  const pen = strip();
  const at = Array.from(
    { length: 15 },
    (_, i) => [i * 25.6 + dice(i, 31) * 13, 28 + dice(i, 32) * 30, 13 + dice(i, 33) * 8] as const,
  );
  for (const [i, [x, tall, r]] of at.entries()) {
    const pink = i % 5 === 1 || i % 7 === 3;
    const ramp: Ramp = pink ? PINK.slice(0, 4) : i % 2 ? WOODS.slice(0, 4) : SPRING.slice(0, 4);
    twice(x, (px) => {
      pen.tube(
        [
          [px, 2],
          [px + 1, -tall],
        ],
        [3.2, 2],
        ROOT.slice(0, 3),
        { edge: WOODS[0] },
      );
      for (const [dx, dy, k] of [
        [-0.85, 0.3, 0.74],
        [0.85, 0.35, 0.72],
        [-0.3, -0.5, 0.8],
        [0.4, -0.35, 0.86],
        [0, 0.15, 0.9],
      ])
        pen.ball(px + dx * r, -tall + dy * r, r * k, r * k * 0.86, ramp, { edge: ramp[0] });
    });
  }
  for (let i = 0; i < 20; i++)
    twice(i * 19.2 + dice(i, 35) * 9, (px) =>
      pen.ball(px, 1, 10 + dice(i, 36) * 6, 7 + dice(i, 37) * 6, WOODS.slice(0, 3), { edge: WOODS[0] }),
    );
  return pen.on;
}
export function crags(): Sketch {
  const pen = strip();
  for (let i = 0; i < 26; i++) {
    const tall = 14 + dice(Math.floor(i / 4), 41) * 58 * (0.55 + dice(i, 42) * 0.45),
      wide = 5 + dice(i, 43) * 4;
    twice(i * 14.8 + dice(i, 44) * 7, (px) => {
      pen.paint(
        [px - wide, -tall - 3, px + wide, 8],
        (x, y) => {
          const top = -tall + (x - px) * 0.18;
          if (y < top) return null;
          if (y < top + 2.4) return BASALT[4];
          const side = (x - px) / wide;
          return side < -0.45 ? BASALT[3] : side < 0.35 ? BASALT[2] : BASALT[1];
        },
        INK,
      );
    });
  }
  // The light of what runs behind them.
  for (let i = 0; i < 5; i++)
    twice(30 + i * 77, (px) =>
      pen
        .ball(px, 6, 25, 4, [LAVA[1]])
        .ball(px, 6.5, 20, 2.6, [LAVA[2]])
        .ball(px - 3, 7, 11, 1.2, [LAVA[3]]),
    );
  return pen.on;
}
export function firs(): Sketch {
  const pen = strip();
  for (let i = 0; i < 17; i++) {
    const tall = 34 + dice(i, 51) * 44;
    twice(i * 22.6 + dice(i, 52) * 11, (px) => {
      pen.rect(px - 1, -6, 3, 9, ROOT[0]);
      for (let k = 0; k < 4; k++) {
        const y = -4 - (k * tall) / 4.6,
          w = (tall * 0.3 * (4.4 - k)) / 4.4;
        pen.poly(
          [
            [px - w, y],
            [px, y - tall * 0.34],
            [px + w, y],
          ],
          PINE[1],
          { edge: PINE[0] },
        );
        pen.poly(
          [
            [px - w, y],
            [px, y - tall * 0.34],
            [px - w * 0.2, y],
          ],
          PINE[2],
        );
        pen
          .poly(
            [
              [px - w * 0.95, y - 1],
              [px, y - tall * 0.34],
              [px - w * 0.1, y - tall * 0.16],
              [px - w * 0.5, y - 2],
            ],
            SNOW[4],
          )
          .poly(
            [
              [px, y - tall * 0.34],
              [px + w * 0.6, y - tall * 0.1],
              [px + w * 0.2, y - tall * 0.13],
            ],
            SNOW[2],
          );
      }
    });
  }
  for (let i = 0; i < 12; i++)
    twice(i * 32 + dice(i, 55) * 14, (px) => pen.ball(px, 4, 17, 7, SNOW.slice(1), { bias: 0.1 }));
  return pen.on;
}

/** The ground, from the edge where it is seen from its side to what is under whoever looks. It repeats without a seam. */
export const GROUND = { width: 256, height: 150 };
const wrapped = (x: number, y: number, size: number): number => noise(x, y, size, GROUND.width);
type Floor = (x: number, y: number, deep: number) => Color;
function ground(floor: Floor): Sketch {
  const pen = new Pen(GROUND.width, GROUND.height, 0, 0);
  // Further away it is seen flatter.
  return pen.paint([0, 0, GROUND.width, GROUND.height], (x, y) =>
    floor(x, 40 + y * (2.2 - (y / GROUND.height) * 0.8), y / GROUND.height),
  ).on;
}
export const meadow = (): Sketch =>
  ground((x, y, deep) => {
    const n = wrapped(x + wrapped(x, y, 16) * 18, y, 32) * 0.55 + wrapped(x, y, 8) * 0.25 + wrapped(x, y, 4) * 0.2;
    const blade = wrapped(x * 2, y * 0.5, 4);
    if (deep > 0.1 && n > 0.62 && dice(x >> 1, y >> 1, 71) > 0.93)
      return dice(x >> 1, y >> 1, 72) > 0.5 ? PINK[3] : RAMPS.straw[3];
    return pick(GRASS, clamp(0.72 - deep * 0.55 + (n - 0.5) * 0.7 + (blade > 0.72 ? 0.14 : 0), 0, 0.9));
  });
/** The grass that is seen in front of whoever treads on it. */
export const BLADES = { width: 256, height: 12 };
export const blades = (): Sketch =>
  new Pen(BLADES.width, BLADES.height, 0, BLADES.height).paint([0, -BLADES.height, BLADES.width, 0], (x, y) => {
    const tall = 1 + dice(x, 91) ** 2 * 5 + noise(x, 5, 16, BLADES.width) * 4;
    return -y > tall ? null : GRASS[-y > tall - 1.4 ? 4 : dice(x, 92) > 0.35 ? 3 : 2];
  }).on;
export const cinders = (): Sketch =>
  ground((x, y, deep) => {
    const { gap, id } = cell(x, y * 1.2, 32, 81);
    const [left, right] = [cell(x + 256, y * 1.2, 32, 81), x < 40 || x > 216];
    const seam = right ? Math.min(gap, left.gap) : gap;
    const hot = wrapped(x, y + 90, 64) > 0.55;
    if (seam < 1.4) return hot ? LAVA[3] : BASALT[0];
    if (seam < 3) return hot ? LAVA[1] : BASALT[0];
    return pick(BASALT, clamp(0.74 - deep * 0.55 + (id - 0.5) * 0.24 + (wrapped(x, y, 4) - 0.5) * 0.3, 0, 0.9));
  });
export const drifts = (): Sketch =>
  ground((x, y, deep) => {
    const n = wrapped(x + wrapped(x, y, 32) * 30, y * 2, 64) * 0.7 + wrapped(x, y * 2, 16) * 0.3;
    if (n < 0.3) return pick(ICE, clamp(0.66 - deep * 0.4 + (wrapped(x * 2, y, 8) > 0.7 ? 0.2 : 0), 0, 0.99));
    return pick(SNOW, clamp(0.98 - deep * 0.6 + (n - 0.5) * 0.7, 0, 0.99));
  });

/** What goes by right in front of whoever looks, dark and out of focus: behind it, one land takes the place of another. */
export const NEAR = { width: 250, height: 420 };
export function pillar(): Sketch {
  const pen = new Pen(NEAR.width, NEAR.height, 125, 400);
  return pen.paint([-125, -400, 125, 20], (x, y) => {
    const half = 92 + (noise(y + 500, 3, 60) - 0.5) * 24 + (noise(y + 900, 8, 9) - 0.5) * 7;
    const bark = noise(x + 300, y * 0.16 + 90, 9);
    if (Math.abs(x) > half) return null;
    return Math.abs(x) > half - 5 ? DUSK[0] : bark > 0.7 ? DUSK[1] : bark < 0.24 ? INK : DUSK[0];
  }).on;
}
