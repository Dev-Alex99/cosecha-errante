import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, cycle, film, flame, shadow, wave, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { SIZE, X, Y, blade, blank, crest, grain, swayed } from '../scenery.ts';
import type { Sketch } from '../sketch.ts';
import { cone, smoke } from '../cone.ts';
import { HEAD } from './beast.ts';

// The land of the volcanoes: cones that breathe, columns of basalt, burnt trees, and ash and embers in the air.

const { basalt: ROCK, ash: ASH, lava: LAVA, scorched: DRY, fire: FIRE, leather: CHAR } = RAMPS;
const DARK = ROCK[0];

function columns(list: readonly (readonly [x: number, y: number, tall: number])[], hot: boolean): Pose {
  const body = blank(),
    glow = blank();
  for (const [dx, dy, tall] of list) {
    const [x, y] = [X + dx, Y + dy];
    const r = 7;
    body.poly(
      [
        [x - r, y - tall],
        [x + r, y - tall],
        [x + r, y - 1],
        [x + 3, y + 2],
        [x - 3, y + 2],
        [x - r, y - 1],
      ],
      ROCK[2],
      { edge: DARK },
    );
    body.poly(
      [
        [x - r, y - tall],
        [x - 3, y - tall + 2],
        [x - 3, y + 2],
        [x - r, y - 1],
      ],
      ROCK[3],
    );
    body.poly(
      [
        [x + 3, y - tall + 2],
        [x + r, y - tall],
        [x + r, y - 1],
        [x + 3, y + 2],
      ],
      ROCK[1],
    );
    body.poly(
      [
        [x - r, y - tall],
        [x - 3.5, y - tall - 3],
        [x + 3.5, y - tall - 3],
        [x + r, y - tall],
        [x + 3.5, y - tall + 3],
        [x - 3.5, y - tall + 3],
      ],
      ROCK[4],
    );
    body.poly(
      [
        [x - 3, y - tall + 3],
        [x + 3.5, y - tall + 3],
        [x + r, y - tall],
        [x + 3, y - tall],
      ],
      ASH[2],
    );
    for (let k = 9; k < tall; k += 11) body.rect(x - r + 1, y - tall + k + (dx % 3), r * 2 - 1, 1, ROCK[1]);
    if (hot && dy >= 0)
      glow
        .rect(x - r, y - 1, 2, 2, LAVA[2])
        .rect(x - 3, y + 2, 6, 1, LAVA[3])
        .rect(x + 4, y, 3, 1, LAVA[2]);
  }
  return { ground: shadow(blank(), X + 4, Y + 1, 30, 9), body: body.contour(DARK), glow };
}

/** Lava that jumps out of a hole. */
function spout(turn: number): Pose {
  const body = blank()
    .ball(X, Y, 19, 9, ROCK, { edge: DARK })
    .ball(X, Y - 3, 12, 4.4, [LAVA[0]], { edge: DARK });
  grain(body, ROCK, 3);
  const glow = blank()
    .ball(X, Y - 3, 10, 3.2, [LAVA[2]])
    .ball(X, Y - 3, 6, 2, [LAVA[4]]);
  const tall = 24 + wave(turn) * 9;
  glow.tube(
    [
      [X, Y - 3],
      [X + wave(turn + 0.2), Y - tall * 0.6],
      [X, Y - tall],
    ],
    [5, 3.2, 3.6],
    [LAVA[2]],
  );
  glow.tube(
    [
      [X, Y - 3],
      [X, Y - tall * 0.8],
    ],
    [3.2, 1.8],
    [LAVA[3]],
  );
  glow.tube(
    [
      [X, Y - 3],
      [X, Y - tall * 0.5],
    ],
    [1.6, 0.8],
    [LAVA[4]],
  );
  for (let i = 0; i < 9; i++) {
    const t = (turn + i * 0.37) % 1,
      side = i % 2 ? 1 : -1;
    const x = X + side * t * (9 + (i % 4) * 6),
      y = Y - tall * 0.9 - Math.sin(t * 2.6) * 15 + t * t * 40;
    if (y < Y + 4) glow.ball(x, y, 2.6 * (1 - t * 0.6), 2.6 * (1 - t * 0.6), [LAVA[t < 0.35 ? 4 : t < 0.7 ? 3 : 2]]);
  }
  return { ground: shadow(blank(), X, Y + 3, 24), body, glow };
}

function burnt(turn: number, tall: number): Pose {
  const body = blank();
  const WOOD = [CHAR[0], CHAR[1], ROCK[3], ASH[2]] as const;
  body.tube(
    [
      [X, Y],
      [X - 3, Y - tall * 0.5],
      [X + 2, Y - tall],
    ],
    [4.4, 1.6],
    WOOD,
    { edge: DARK },
  );
  const arms = [
    [0.45, -19, -13],
    [0.6, 17, -17],
    [0.8, -11, -14],
    [0.95, 9, -10],
  ] as const;
  for (const [up, dx, dy] of arms)
    body.tube(
      [
        [X - 2, Y - tall * up],
        [X + dx * 0.6, Y - tall * up + dy * 0.3],
        [X + dx, Y - tall * up + dy],
      ],
      [2, 0.6],
      WOOD,
      { edge: DARK },
    );
  body.contour(DARK);
  const glow = blank();
  arms.forEach(([up, dx, dy], i) => {
    const [x, y] = [X + dx, Y - tall * up + dy];
    if (i % 2 === 0) flame(glow, x, y + 1, 7 + wave(turn + i * 0.3) * 2, turn + i * 0.2);
    else glow.rect(x - 1, y, 2, 2, LAVA[wave(turn + i * 0.3) > 0 ? 3 : 2]);
  });
  for (const [dy, i] of [
    [6, 0],
    [14, 1],
    [25, 2],
    [31, 3],
  ])
    glow.rect(X - 2 - (i % 2), Y - dy, 2, 1, LAVA[wave(turn + i * 0.25) > 0 ? 3 : 1]);
  return { ground: shadow(blank(), X + 3, Y + 1, 15), body, glow };
}

function shards(tall: number): Pose {
  const body = blank();
  const GLASS = [ROCK[0], ROCK[1], RAMPS.tick[1], RAMPS.locust[2]] as const;
  blade(body, X - 9, Y - 1, 10, tall * 0.65, -6, GLASS, DARK);
  blade(body, X + 9, Y, 11, tall * 0.75, 6, GLASS, DARK);
  blade(body, X, Y + 2, 13, tall, 1, GLASS, DARK);
  return { ground: shadow(blank(), X + 2, Y + 2, 20), body: body.contour(DARK) };
}

function salamander(turn: number, wink: boolean): Pose {
  const body = blank(),
    glow = blank();
  const SKIN = [ROCK[0], ROCK[2], ROCK[3], ROCK[4]] as const;
  body.tube(
    [
      [X - 6, Y - 4],
      [X - 15, Y - 3],
      [X - 19, Y - 8 + wave(turn) * 3],
    ],
    [3, 0.8],
    SKIN,
  );
  body.ball(X, Y - 5, 9, 4.6, SKIN).ball(X + 10, Y - 7, 5, 3.8, SKIN);
  for (const dx of [-5, 5])
    body.tube(
      [
        [X + dx, Y - 3],
        [X + dx + 2, Y],
      ],
      [1.6, 1.2],
      SKIN,
    );
  body.contour(DARK);
  for (const dx of [-6, -2, 2, 6])
    glow.rect(X + dx, Y - 9 + Math.abs(dx) / 4, 2, 2, LAVA[wave(turn + dx * 0.08) > 0 ? 3 : 2]);
  if (!wink) glow.rect(X + 11, Y - 9, 2, 2, LAVA[4]);
  flame(glow, X - 19, Y - 7 + wave(turn) * 3, 6 + wave(turn * 2), turn);
  return { ground: shadow(blank(), X, Y, 13), body, glow };
}

const flakes = ['aa./bab/.b.', 'ab./.bb/...', '.aa/bb./.b.', 'a../ab./.b.'];
const ash = (rows: string): Pose => ({
  body: blank().stamp(rows.replaceAll('/', ' '), { a: ASH[4], b: ASH[2] }, X, Y),
});
const ember = (step: number, r: number): Pose => ({
  glow: blank()
    .rect(X, Y, r, r, LAVA[step])
    .dot(X, Y, LAVA[Math.min(4, step + 1)]),
});

const tuft = (lean: number, tall: number): Pose => {
  const body = blank();
  for (const [dx, k, i] of [
    [-3, 0.6, 1],
    [-1, 1, 4],
    [1, 0.8, 3],
    [3, 0.55, 2],
  ] as const)
    body.tube(
      [
        [X + dx * 0.6, Y],
        [X + dx * 1.2 + lean, Y - tall * k],
      ],
      [0.6, 0.5],
      [DRY[i]],
    );
  return { body };
};
/** What survives here: a flower like a coal. */
const bloom = (many: number): Pose => {
  const body = blank();
  for (let i = 0; i < many; i++) {
    const [x, y] = [X + i * 5 - 4, Y + ((i * 3) % 5) - 2];
    body
      .rect(x, y, 1, 4, DRY[0])
      .rect(x - 1, y - 1, 3, 2, LAVA[2])
      .dot(x, y - 1, LAVA[4])
      .dot(x, y - 2, LAVA[3]);
  }
  return { body };
};
const pebble = (r: number): Pose => ({
  body: blank()
    .ball(X, Y + 1, r + 1, r * 0.7, [DRY[0]])
    .ball(X, Y, r, r * 0.8, ROCK.slice(1), { edge: ROCK[0] }),
});
function rim(kind: number): Pose {
  const body = blank();
  if (kind === 0) {
    const GLASS = [ROCK[0], ROCK[1], ROCK[3], ASH[3]] as const;
    blade(body, X - 5, Y, 7, 12, -4, GLASS, DARK);
    blade(body, X + 5, Y, 7, 10, 4, GLASS, DARK);
    blade(body, X, Y + 1, 8, 17, 0, GLASS, DARK);
  } else if (kind === 1)
    body.ball(X, Y - 2, 9, 5, ASH.slice(0, 4), { edge: ROCK[0] }).ball(X + 5, Y - 1, 5, 3, ASH.slice(0, 4));
  else if (kind === 2) {
    for (const [x, y, r] of [
      [-6, -1, 3.4],
      [6, -1, 3.6],
      [0, -2, 4.4],
      [-1, -6, 3],
    ] as const)
      body.ball(X + x, Y + y, r, r * 0.8, ROCK, { edge: DARK });
    for (const [x, y, step] of [
      [-6, -1, 2],
      [5, -2, 3],
      [-1, -3, 4],
      [0, -2, 3],
      [-2, -7, 2],
      [2, 0, 2],
    ] as const)
      body.rect(X + x, Y + y, 2, 1, LAVA[step]);
  } else {
    body
      .ball(X - 4, Y - 3, 5, 4, ROCK.slice(1), { edge: DARK })
      .ball(X + 4, Y - 4, 6, 5, ROCK.slice(1), { edge: DARK });
    body
      .rect(X, Y - 3, 1, 4, LAVA[2])
      .dot(X, Y - 2, LAVA[4])
      .rect(X + 3, Y - 6, 3, 1, LAVA[1]);
  }
  return { body: body.contour(INK) };
}

/** The ground that breaks under each foot, and what is seen through it. */
const print = (heat: number): Pose => {
  const body = blank()
    .ball(X, Y, 34, 21, [ROCK[0]])
    .ball(X + 1, Y + 2, 31, 18, [ROCK[1]]);
  for (const dy of [-13, 0, 13]) body.ball(X + 33, Y + dy * 0.8, 7, 5, [ROCK[0]]);
  const cracks = body;
  if (heat > 0)
    for (const [a, long, bend] of [
      [0.05, 30, 6],
      [0.2, 19, -5],
      [0.38, 27, 5],
      [0.52, 30, -4],
      [0.68, 19, 6],
      [0.85, 26, -6],
    ] as const) {
      const [c, s] = [Math.cos(a * Math.PI * 2), Math.sin(a * Math.PI * 2) * 0.62];
      const path = [
        [X, Y],
        [X + c * long * 0.5 + bend, Y + s * long * 0.5],
        [X + c * long, Y + s * long],
      ] as const;
      cracks.tube(path, [1.6 * heat, 0.6], [LAVA[heat > 0.7 ? 2 : 1]]);
      if (heat > 0.4) cracks.tube(path, [0.8 * heat, 0.4], [LAVA[heat > 0.7 ? 4 : 3]]);
    }
  return { body };
};
const puff = (t: number): Pose => {
  const body = blank(),
    glow = blank();
  burst(body, X, Y - 3, t, {
    angles: around(10, 0.03),
    reach: 46,
    flat: 0.45,
    rise: 9,
    size: 8,
    ramp: ASH.slice(0, 4),
  });
  burst(glow, X, Y - 5, t, {
    angles: around(13, 0.07),
    reach: 56,
    flat: 0.5,
    rise: 30,
    fall: 16,
    size: 2.6,
    ramp: FIRE,
  });
  return { body, glow };
};

/** Soot on its head: its moss burnt, and there are still coals in it. */
function crownOf(turn: number): Pose {
  const body = blank(),
    glow = blank();
  for (let x = 18; x < 160; x++) {
    const top = crest(x);
    const back = Math.max(0, Math.min(1, (118 - x) / 40));
    const much = 5 + back * 12 + (noise(x, 5, 13) - 0.4) * 14 + (noise(x, 9, 4) - 0.5) * 6;
    for (let y = 0; y < 120; y++) {
      const color = HEAD.colorAt(y * HEAD.width + x);
      if (!color || color === INK) continue;
      if ((RAMPS.shell as readonly string[]).includes(color)) {
        if (noise(x, y, 6) > 0.5)
          body.dot(x, y, ROCK[Math.min(4, 1 + (RAMPS.shell as readonly string[]).indexOf(color) - 1)]);
        continue;
      }
      const down = y - top;
      const moss = (RAMPS.grass as readonly string[]).indexOf(color);
      const coal = noise(x + 9, y + 3, 5);
      if (moss >= 0) {
        body.dot(x, y, ROCK[Math.min(4, moss + 1)]);
        if (coal > 0.72)
          glow.dot(x, y, LAVA[wave(turn + x * 0.09 + y * 0.05) > 0.1 ? (coal > 0.82 ? 4 : 3) : coal > 0.82 ? 3 : 1]);
        continue;
      }
      if (down > much) continue;
      const dust = noise(x, y, 6) * 0.7 + noise(x, y, 3) * 0.3;
      body.dot(
        x,
        y,
        much - down < 2 ? ROCK[3] : down < 2 ? ASH[3] : dust > 0.6 ? ASH[2] : dust < 0.36 ? ROCK[3] : ASH[1],
      );
    }
  }
  return { body, glow };
}
const lean = (sketch: Sketch, by: number): Sketch => swayed(sketch, by, Y, 60);

const one = { ticks: 1, outline: false } as const;
const loop = (ticks: number) => ({ ticks, loop: true, outline: false }) as const;
const TALL = [
  [-16, -6, 30],
  [15, -7, 38],
  [0, -9, 52],
  [-9, 0, 40],
  [8, -1, 28],
  [-20, 3, 15],
  [20, 3, 18],
  [0, 5, 20],
] as const;
const LOW = [
  [-9, -4, 18],
  [8, -5, 27],
  [0, 1, 20],
  [-15, 3, 9],
  [15, 3, 11],
] as const;
export default {
  pack: 'volcano',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    cone: film(cycle(6, cone), loop(5)),
    smoke: film(
      cycle(6, smoke).map(({ body }) => ({ body: lean(body!, 0) })),
      loop(7),
    ),
    columns: film([columns(TALL, true), columns(LOW, true)], one),
    spout: film(cycle(6, spout), loop(3)),
    burnt: film(
      cycle(4, (turn) => burnt(turn, 38)),
      loop(4),
    ),
    shards: film([shards(34), shards(22)], one),
    salamander: film(
      [...cycle(4, (turn) => salamander(turn, false)), ...cycle(4, (turn, i) => salamander(turn, i === 1))],
      loop(6),
    ),
    ash: film(flakes.map(ash), loop(8)),
    ember: film([ember(3, 2), ember(3, 2), ember(2, 2), ember(3, 1)], loop(3)),
    tuft: film([tuft(0, 5), tuft(1.4, 5), tuft(-1, 4), tuft(1, 7)], one),
    bloom: film([bloom(1), bloom(2)], one),
    pebble: film([pebble(3.6), pebble(2.6)], one),
    rim: film([rim(0), rim(1), rim(2), rim(3)], one),
    print: film([1, 0.6, 0.35, 0].map(print), { ticks: [24, 30, 40, 40], outline: false }),
    puff: film([0.1, 0.3, 0.52, 0.72, 0.9].map(puff), { ticks: [2, 3, 3, 3, 3], outline: false }),
    head: film(cycle(3, crownOf), loop(9)),
  },
} satisfies EntityDrawing;
