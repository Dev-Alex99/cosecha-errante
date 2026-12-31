import type { EntityDrawing } from '../drawing.ts';
import { noise } from '../pixels.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { around, burst, cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blade, blank, crest, grain, swayed } from '../scenery.ts';
import type { Sketch } from '../sketch.ts';
import { HEAD } from './beast.ts';

// The frozen lands: spires, firs under the snow, and a wind that carries it all.

const { ice: ICE, snow: SNOW, pine: PINE, root: BARK, ash: ASH, chili: RED, locust: BLUE, straw: STRAW } = RAMPS;
const DARK = ICE[0];
const FACETS = [ICE[1], ICE[2], ICE[3], ICE[4]] as const;

const drift = (on: Sketch, list: readonly (readonly [number, number, number, number])[]): Sketch => {
  for (const [x, y, rx, ry] of list) on.ball(X + x, Y + y, rx, ry, SNOW.slice(1), { edge: SNOW[1], bias: 0.15 });
  return on;
};

/** `shine`: where the light runs over them, from 0 to 1. Out of it, nothing. */
function spires(kind: number, shine: number): Pose {
  const body = blank();
  const all = (
    [
      [
        [-24, -3, 15, 36, -9],
        [24, -4, 16, 44, 10],
        [-11, -4, 18, 66, -5],
        [11, -2, 17, 54, 6],
        [0, 1, 17, 84, 1],
        [-19, 3, 11, 22, -5],
        [18, 3, 12, 26, 5],
      ],
      [
        [-13, -2, 14, 38, -6],
        [13, -2, 13, 31, 7],
        [0, 1, 16, 52, 0],
        [9, 4, 9, 17, 4],
      ],
    ] as const
  )[kind];
  for (const [x, y, wide, tall, lean] of all) blade(body, X + x, Y + y, wide, tall, lean, FACETS, DARK);
  drift(
    body,
    kind
      ? [
          [-12, 4, 11, 5],
          [9, 5, 13, 5],
        ]
      : [
          [-23, 5, 14, 6],
          [21, 5, 15, 6],
          [0, 7, 17, 6],
        ],
  );
  body.contour(DARK);
  const glow = blank();
  const [x, y, , tall, lean] = all[2];
  const at = [
    [0.93, 0],
    [0.55, -4],
    [0.75, 2],
  ][Math.floor(shine * 3)];
  if (at)
    star(
      glow,
      Math.round(X + x + lean * at[0] + at[1]),
      Math.round(Y + y - tall * at[0]),
      shine % 0.33 < 0.17 ? 3 : 1,
      SNOW[4],
    );
  return { ground: shadow(blank(), X + 5, Y + 4, kind ? 26 : 38, kind ? 8 : 12), body, glow };
}

/** Skirts of needles, each one with its snow on top. */
function fir(tall: number): Sketch {
  const on = blank();
  on.tube(
    [
      [X, Y],
      [X, Y - tall * 0.3],
    ],
    [tall * 0.055],
    BARK,
    { edge: PINE[0] },
  );
  const skirts = 5;
  for (let i = 0; i < skirts; i++) {
    const t = i / skirts;
    const y = Y - tall * (0.14 + t * 0.68),
      half = tall * 0.34 * (1 - t * 0.76),
      up = tall * 0.32;
    const ragged = (k: number): number => ((k * 37 + i * 11) % 5) - 2;
    const points: [number, number][] = [[X, y - up]];
    for (let k = 0; k <= 8; k++) {
      const u = 1 - k / 4;
      points.push([X + half * u, y - Math.abs(u) * 3 + (k % 2 ? 3.5 : 0) + ragged(k) * 0.4]);
    }
    on.poly(points, PINE[1], { edge: PINE[0] });
    on.poly(
      [
        [X - 1, y - up + 3],
        [X - half * 0.86, y - 3],
        [X - half * 0.4, y - 1],
        [X - half * 0.1, y - 4],
      ],
      PINE[2],
    );
    on.poly(
      [
        [X + 1, y - up + 6],
        [X + half * 0.2, y - 2],
        [X + half * 0.9, y - 3],
      ],
      PINE[0],
    );
    // The snow weighs on the side the wind does not reach.
    const snow: [number, number][] = [
      [X, y - up - 1],
      [X + half * 0.36, y - up * 0.42],
      [X + half * 0.12, y - up * 0.46],
      [X, y - up * 0.26],
      [X - half * 0.25, y - up * 0.4],
      [X - half * 0.5, y - up * 0.16],
      [X - half * 0.76, y - up * 0.2],
    ];
    on.poly(snow, SNOW[3]);
    on.poly(
      [
        [X, y - up],
        [X - half * 0.62, y - up * 0.26],
        [X - half * 0.4, y - up * 0.5],
      ],
      SNOW[4],
    );
    on.tube(
      [
        [X + half * 0.45, y - 3],
        [X + half * 0.75, y - 4],
      ],
      [1.3, 0.8],
      [SNOW[2]],
    );
    on.tube(
      [
        [X - half * 0.55, y - 2],
        [X - half * 0.88, y - 4],
      ],
      [1.6, 0.9],
      [SNOW[3]],
    );
  }
  return on;
}
const firs = (tall: number): Pose[] => {
  const still = fir(tall);
  const foot = drift(blank(), [
    [-6, 1, 9, 3.4],
    [6, 2, 9, 3.4],
  ]);
  return cycle(4, (turn) => ({
    ground: shadow(blank(), X + 5, Y + 2, tall * 0.36),
    body: swayed(still, Math.round(wave(turn) * 1.2), Y, tall)
      .add(foot)
      .contour(PINE[0]),
  }));
};

const boulder = (size: number): Pose => {
  const body = blank().ball(X, Y - size * 0.4, size, size * 0.74, ASH.slice(0, 4), { edge: DARK });
  grain(body, ASH, 4, 0.25);
  body.ball(X + size * 0.75, Y - size * 0.1, size * 0.5, size * 0.42, ASH.slice(0, 3), { edge: DARK });
  drift(body, [
    [-1, -size * 0.92, size * 0.8, size * 0.32],
    [size * 0.75, -size * 0.45, size * 0.4, size * 0.2],
    [-size * 0.6, 1, size * 0.7, size * 0.24],
  ]);
  return { ground: shadow(blank(), X + 3, Y + 2, size * 1.3), body: body.contour(DARK) };
};

const crystals = (shine: number): Pose => {
  const body = blank();
  const MINT = [ICE[1], ICE[3], ICE[4], SNOW[4]] as const;
  blade(body, X - 6, Y, 7, 15, -5, MINT, DARK);
  blade(body, X + 6, Y, 7, 13, 5, MINT, DARK);
  blade(body, X, Y + 1, 8, 22, 1, MINT, DARK);
  const glow = blank();
  if (shine < 0.5) star(glow, X + 1, Y - 17, shine < 0.25 ? 1 : 3, SNOW[4]);
  return { ground: shadow(blank(), X, Y + 1, 12), body: drift(body, [[0, 3, 11, 3]]).contour(DARK), glow };
};

/** A penguin with a scarf that somebody knitted for it. */
function penguin(step: number, wave_: number): Pose {
  const body = blank();
  const COAT = [BLUE[0], BLUE[1], BLUE[2]] as const;
  const x = X + step;
  body.rect(x - 4, Y - 1, 3, 2, STRAW[2]).rect(x + 1, Y - 1, 3, 2, STRAW[2]);
  body
    .ball(x, Y - 8, 5.6, 7.6, COAT)
    .ball(x + 1, Y - 7, 3.8, 6, SNOW.slice(2))
    .ball(x, Y - 16, 4.4, 4, COAT);
  body
    .ball(x + 2, Y - 15, 2.4, 2, [SNOW[4]])
    .dot(x + 2, Y - 16, INK)
    .rect(x + 4, Y - 15, 3, 1, STRAW[2]);
  body.tube(
    [
      [x - 5, Y - 11],
      [x - 8, Y - 7 - wave_ * 7],
    ],
    [1.5, 1],
    COAT,
  );
  body.rect(x - 4, Y - 13, 9, 2, RED[2]).rect(x - 6, Y - 12, 2, 5, RED[1]);
  return { ground: shadow(blank(), X, Y, 8), body: body.contour(INK) };
}

/** Of three sizes: the smallest are the farthest ones. */
const flake = (rows: string, near: boolean): Pose => ({
  body: blank().stamp(rows, { a: SNOW[4], b: SNOW[near ? 3 : 1] }, X, Y),
});
/** The wind, seen. */
const gust = (t: number): Pose => {
  const body = blank();
  for (const [dy, from, long] of [
    [0, 0, 46],
    [4, 12, 30],
    [-5, 20, 24],
  ] as const)
    for (let i = 0; i < long; i++) {
      const x = X + 30 - from - i - t * 26,
        k = i / long;
      if (k > 1 - t * 0.9 || k < t * 0.35 - 0.2 || (i * 7) % 11 === 0) continue;
      body.dot(x, Y - 20 + dy + Math.sin(i * 0.16 + t * 3) * 2, SNOW[k < 0.5 ? 4 : 3]);
    }
  return { body };
};

const tuft = (kind: number): Pose => {
  const body = blank();
  for (const [dx, k] of [
    [-3, 3],
    [-1, 5],
    [1, 4],
    [3, 3],
  ] as const) {
    const lean = kind - 1;
    body.tube(
      [
        [X + dx * 0.6, Y],
        [X + dx * 1.2 + lean, Y - k - (kind % 2)],
      ],
      [0.6, 0.5],
      [RAMPS.frost[kind === 1 ? 1 : 0]],
    );
    body.dot(X + dx * 1.2 + lean, Y - k - (kind % 2), SNOW[4]);
  }
  return { body };
};
const bloom = (many: number): Pose => {
  const body = blank();
  for (let i = 0; i < many; i++) {
    const [x, y] = [X + i * 6 - 4, Y + ((i * 3) % 5) - 2];
    body.rect(x, y, 1, 4, RAMPS.frost[0]);
    body
      .dot(x - 1, y, BLUE[3])
      .dot(x + 1, y, BLUE[2])
      .dot(x, y - 1, BLUE[4])
      .dot(x, y + 1, BLUE[2])
      .dot(x, y, SNOW[4]);
  }
  return { body };
};
const pebble = (r: number): Pose => ({
  body: blank()
    .ball(X, Y, r, r * 0.8, ASH.slice(0, 4), { edge: SNOW[0] })
    .ball(X, Y - r * 0.5, r * 0.8, r * 0.42, SNOW.slice(3)),
});
function rim(kind: number): Pose {
  const body = blank();
  if (kind === 0 || kind === 2) {
    const k = kind ? 0.7 : 1;
    blade(body, X - 5, Y, 7 * k, 14 * k, -4, FACETS, DARK);
    blade(body, X + 5, Y, 7 * k, 11 * k, 4, FACETS, DARK);
    blade(body, X, Y + 1, 8 * k, 20 * k, 0, FACETS, DARK);
  }
  drift(
    body,
    kind === 1
      ? [
          [-5, -2, 9, 5],
          [6, -1, 7, 4],
        ]
      : kind === 3
        ? [[0, -2, 7, 4]]
        : [
            [-3, 2, 7, 2.6],
            [5, 2, 6, 2.4],
          ],
  );
  return { body: kind % 2 ? body : body.contour(DARK) };
}

const print = (): Pose => {
  const body = blank()
    .ball(X, Y, 36, 23, [SNOW[4]])
    .ball(X, Y - 1, 34, 21, [SNOW[1]])
    .ball(X + 1, Y + 2, 31, 18, [SNOW[2]]);
  for (const dy of [-13, 0, 13]) body.ball(X + 34, Y + dy * 0.8, 7, 5, [SNOW[1]]);
  body.ball(X - 4, Y - 3, 18, 8, [SNOW[1]]);
  return { body };
};
const puff = (t: number): Pose => {
  const body = blank();
  burst(body, X, Y - 3, t, { angles: around(11, 0.03), reach: 50, flat: 0.45, rise: 12, size: 9, ramp: SNOW.slice(1) });
  burst(body, X, Y - 5, t, {
    angles: around(13, 0.07),
    reach: 62,
    flat: 0.5,
    rise: 26,
    fall: 18,
    size: 2.6,
    ramp: SNOW.slice(3),
  });
  return { body };
};
/** What it breathes out: a cloud that opens and breaks up. */
const breath = (t: number): Pose => {
  const body = blank();
  const k = 1 - Math.max(0, t - 0.35) * 1.35;
  for (const [dx, dy, r] of [
    [0, 0, 6],
    [11, -3, 8],
    [23, -2, 9],
    [16, 5, 6],
    [31, -7, 6],
    [7, -8, 4],
  ] as const) {
    const size = r * (0.55 + t * 0.9) * k;
    if (size > 0.8)
      body.ball(X + dx * (0.5 + t * 1.2), Y + dy * (0.6 + t) - t * 9, size, size * 0.72, [SNOW[2], SNOW[3], SNOW[4]]);
  }
  return { body };
};

/** Snow on its head, deep on its nape and thin on its snout, with drops of ice where it ends. */
function cap(): Pose {
  const body = blank();
  const own = (x: number, y: number): Color | null => HEAD.colorAt(y * HEAD.width + x) as Color | null;
  const isHorn = (color: Color | null): boolean => (RAMPS.shell as readonly string[]).includes(color ?? '');
  const deepest = (x: number): number => {
    const back = Math.max(0, Math.min(1, (112 - x) / 40));
    return 5 + back * 13 + (noise(x, 5, 13) - 0.4) * 13 + (noise(x, 9, 5) - 0.5) * 5;
  };
  for (let x = 18; x < 160; x++) {
    const top = crest(x),
      much = deepest(x);
    for (let y = 0; y < 120; y++) {
      const color = own(x, y);
      if (!color) continue;
      if (isHorn(color)) {
        // On its horn, only what fits.
        const above = own(x, y - 3);
        if (!above) body.dot(x, y, own(x, y - 2) ? SNOW[2] : SNOW[4]);
        continue;
      }
      const down = y - top;
      if (down > much || (color === INK && down > 3)) continue;
      const left = much - down;
      const heaped = noise(x, y, 7) * 0.7 + noise(x, y, 3) * 0.3;
      if (left < 1.2) body.dot(x, y, SNOW[0]);
      else if (left < 3) body.dot(x, y, SNOW[1]);
      else
        body.dot(
          x,
          y,
          color === INK ? SNOW[1] : heaped > 0.62 ? SNOW[2] : down < 3 || heaped < 0.34 ? SNOW[4] : SNOW[3],
        );
    }
    // Icicles over its brow and its cheek.
    if (x % 6 === 2 && x < 118) {
      const long = 2 + ((x * 7) % 5);
      for (let i = 0; i < long; i++)
        if (own(x, Math.round(top + much + i))) body.dot(x, Math.round(top + much) + i, i < long / 2 ? ICE[4] : ICE[3]);
    }
  }
  return { body };
}
const tracks = (): Pose => ({
  body: blank()
    .rect(X - 1, Y, 3, 2, SNOW[1])
    .rect(X - 1, Y + 2, 3, 1, SNOW[4] as Color),
});

const one = { ticks: 1, outline: false } as const;
const loop = (ticks: number | number[]) => ({ ticks, loop: true, outline: false }) as const;
const GLINT = [60, 3, 5, 3, 30, 3, 5];
const glints = [1, 0.05, 0.2, 0.4, 1, 0.72, 0.9];
export default {
  pack: 'ice',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    spires: film(
      glints.map((t) => spires(0, t)),
      loop(GLINT),
    ),
    spire: film(
      glints.map((t) => spires(1, t)),
      loop(GLINT.toReversed()),
    ),
    fir: film(firs(74), loop(12)),
    sapling: film(firs(40), loop(9)),
    boulder: film([boulder(15), boulder(9)], one),
    crystals: film([1, 0.1, 0.3].map(crystals), loop([40, 3, 5])),
    penguin: film(
      [penguin(0, 0), penguin(0, 1), penguin(0, 0.3), penguin(0, 1), penguin(1, 0), penguin(-1, 0)],
      loop([40, 5, 5, 5, 12, 12]),
    ),
    far: film([flake('a', false)], one),
    snow: film([flake('aab abb', false), flake('.a. aab .b.', false), flake('aa ab', false)], one),
    near: film([flake('.aaa. aaaab aaabb .bbb.', false), flake('.aa. aaab aabb .bb.', false)], one),
    gust: film([0, 0.18, 0.36, 0.54, 0.72, 0.9].map(gust), { ticks: 3, outline: false }),
    tuft: film([tuft(0), tuft(1), tuft(2)], one),
    bloom: film([bloom(1), bloom(2)], one),
    pebble: film([pebble(3.8), pebble(2.8)], one),
    rim: film([rim(0), rim(1), rim(2), rim(3)], one),
    print: film([print()], one),
    puff: film([0.1, 0.3, 0.52, 0.72, 0.9].map(puff), { ticks: [2, 3, 3, 3, 3], outline: false }),
    breath: film([0.05, 0.2, 0.38, 0.56, 0.74, 0.92].map(breath), { ticks: [3, 4, 5, 6, 7, 7], outline: false }),
    tracks: film([tracks()], one),
    head: film([cap()], one),
  },
} satisfies EntityDrawing;
