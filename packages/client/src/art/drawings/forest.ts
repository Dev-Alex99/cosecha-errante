import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, type Ramp } from '../palette.ts';
import { around, burst, film, shadow, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, crest, grain } from '../scenery.ts';
import { CHERRY, DARK, OAK, YOUNG, crown, trunk, windy } from '../trees.ts';
import { HEAD } from './beast.ts';
import { Sketch } from '../sketch.ts';

// The wood in spring: what passes by, what falls, what grows on the shell and what the beast raises when it steps.

const { woods: WOODS, blossom: PINK, root: BARK, spring: SPRING, linen: LINEN, straw: STRAW, ash: ASH } = RAMPS;

function bush(flowers: Ramp): Pose {
  const on = blank();
  for (const [x, y, r] of [
    [-11, -7, 9],
    [11, -6, 9],
    [0, -11, 11],
    [-3, -4, 9],
  ] as const)
    on.ball(X + x, Y + y, r, r * 0.85, WOODS, { edge: DARK });
  grain(on, WOODS, 3, 0.3);
  for (const [x, y] of [
    [-13, -9],
    [-6, -16],
    [2, -10],
    [8, -15],
    [13, -6],
    [-4, -5],
    [5, -3],
  ] as const)
    on.rect(X + x, Y + y, 2, 2, flowers[3])
      .dot(X + x, Y + y, flowers[4])
      .dot(X + x + 1, Y + y + 2, flowers[2]);
  return { ground: shadow(blank(), X + 2, Y + 1, 20), body: on.contour(DARK) };
}

function mushrooms(): Pose {
  const body = blank(),
    glow = blank();
  for (const [x, y, r] of [
    [9, 2, 5],
    [-9, 3, 6],
    [0, -4, 9],
  ] as const) {
    body.tube(
      [
        [X + x, Y + y],
        [X + x - 0.5, Y + y - r * 1.5],
      ],
      [r * 0.34, r * 0.26],
      LINEN.slice(1),
      { edge: DARK },
    );
    body.ball(X + x, Y + y - r * 1.6, r, r * 0.68, PINK.slice(0, 4), { edge: DARK });
    for (const [dx, dy] of [
      [-0.45, -0.1],
      [0.1, -0.35],
      [0.5, 0.08],
    ])
      glow.rect(X + x + dx * r, Y + y - r * 1.6 + dy * r, r > 5 ? 2 : 1, r > 5 ? 2 : 1, PINK[4]);
  }
  return { ground: shadow(blank(), X, Y + 3, 15), body, glow };
}

/** Of the old ones who lived here: moss, and a sign on it that still shines. */
function stoneOf(tall: number): Pose {
  const body = blank();
  body.tube(
    [
      [X - 1, Y - 3],
      [X + 1, Y - tall],
    ],
    [tall * 0.3, tall * 0.19],
    ASH.slice(0, 4),
    { edge: DARK },
  );
  grain(body, ASH, 5, 0.25);
  for (const [x, y, r] of [
    [-7, -2, 5],
    [4, -1, 6],
    [2, -tall - 2, 5],
    [-3, -tall * 0.8, 4],
  ] as const)
    body.ball(X + x, Y + y, r, r * 0.6, SPRING.slice(1));
  body.contour(DARK);
  const glow = blank();
  const y = Y - tall * 0.52;
  for (const [dx, dy] of [
    [0, -4],
    [0, 4],
    [-3, -1],
    [3, 1],
    [-2, 2],
    [2, -2],
    [0, 0],
  ])
    glow.dot(X + dx, y + dy, SPRING[4]);
  return { ground: shadow(blank(), X + 3, Y + 1, tall * 0.5), body, glow };
}

const reeds = (lean: number): Pose => {
  const body = blank();
  for (const [x, tall, i] of [
    [-8, 13, 0],
    [-4, 20, 1],
    [0, 16, 2],
    [4, 23, 1],
    [8, 14, 0],
    [2, 11, 2],
    [-6, 9, 2],
  ] as const) {
    const tip = X + x * 1.3 + lean * (tall / 16);
    body.tube(
      [
        [X + x * 0.5, Y],
        [X + x, Y - tall * 0.6],
        [tip, Y - tall],
      ],
      [0.9, 0.5],
      [WOODS[1 + i]],
    );
    if (i === 1)
      body.tube(
        [
          [tip, Y - tall - 1],
          [tip, Y - tall + 4],
        ],
        [1.4],
        [BARK[1], BARK[2]],
      );
  }
  return { ground: shadow(blank(), X, Y, 9), body };
};

/** A deer that grazes, and looks up when something so big goes by. */
function deer(up: number, ear: number): Pose {
  const body = blank();
  const COAT = [BARK[1], BARK[2], BARK[3], LINEN[3]] as const;
  const neck = [X + 11 + (1 - up) * 3, Y - 15 - up * 9 + (1 - up) * 9] as const;
  for (const [x, long, far] of [
    [-7, 9, true],
    [6, 9, true],
    [-5, 10, false],
    [8, 10, false],
  ] as const)
    body.tube(
      [
        [X + x, Y - 9],
        [X + x + (far ? 1 : 0), Y - 10 + long],
      ],
      [1.3, 0.8],
      [far ? BARK[0] : BARK[1]],
    );
  body.ball(X, Y - 11, 10, 5.6, COAT, { edge: DARK });
  body.tube([[X + 7, Y - 12], neck], [3.2, 2], COAT, { edge: DARK });
  body.ball(neck[0] + 3, neck[1] + (1 - up) * 2, 4, 2.6, COAT, { edge: DARK, turn: up ? 0.03 : 0.12 });
  body.dot(neck[0] + 3, neck[1] - 1 + (1 - up) * 2, INK);
  body.tube(
    [
      [neck[0], neck[1] - 1],
      [neck[0] - 4, neck[1] - 3 - ear],
    ],
    [1, 0.6],
    [BARK[2]],
  );
  if (up)
    body.tube(
      [
        [neck[0] + 1, neck[1] - 2],
        [neck[0] - 1, neck[1] - 7],
        [neck[0] + 3, neck[1] - 10],
      ],
      [0.7, 0.5],
      [LINEN[2]],
    );
  for (const [x, y] of [
    [-5, -13],
    [-1, -14],
    [3, -13],
    [-3, -11],
  ])
    body.dot(X + x, Y + y, LINEN[4]);
  body.ball(X - 10, Y - 12, 1.6, 2, [LINEN[4]]);
  return { ground: shadow(blank(), X, Y, 13), body: body.contour(DARK) };
}

function bird(up: number): Pose {
  const body = blank();
  const y = Y - 20;
  body.tube(
    [
      [X - 1, y],
      [X - 4, y - 5 * up],
      [X - 9, y - 7 * up + 2],
    ],
    [1.8, 0.6],
    [LINEN[2], LINEN[4]],
  );
  body.tube(
    [
      [X + 1, y],
      [X - 1, y - 5 * up + 1],
      [X - 4, y - 8 * up + 3],
    ],
    [1.8, 0.6],
    [LINEN[3], LINEN[4]],
  );
  body
    .ball(X, y, 4.4, 1.9, [LINEN[2], LINEN[4]])
    .dot(X + 5, y, STRAW[2])
    .dot(X + 3, y - 1, INK);
  body.contour(WOODS[1]);
  return { ground: shadow(blank(), X, Y, 4), body };
}
function butterfly(open: number): Pose {
  const body = blank();
  const wide = Math.round(1 + open * 3);
  body.rect(X - wide, Y - 4, wide * 2 + 1, 2, PINK[3]).rect(X - wide + 1, Y - 2, wide * 2 - 1, 2, PINK[2]);
  body.rect(X, Y - 4, 1, 4, INK);
  return { body };
}

const petals: readonly string[] = [
  '.pp./ppqq/.qq.',
  '.pp/.pq/pq.',
  '.p./.pq/.q.',
  'ppp./.pqq/....',
  'pp../pqq./.qq.',
  '.p../.pq./..q.',
];
const petal = (rows: string, i: number): Pose => ({
  body: blank().stamp(rows.replaceAll('/', ' '), { p: PINK[i % 3 ? 3 : 4], q: PINK[2] }, X - 1, Y - 1),
});

/** On the shell. */
const firefly = (big: boolean): Pose => {
  const glow = blank().rect(X, Y, 2, 2, SPRING[4]);
  return {
    glow: big
      ? glow
          .dot(X, Y, LINEN[4])
          .dot(X - 1, Y, WOODS[3])
          .dot(X + 2, Y + 1, WOODS[3])
      : glow,
  };
};
const tuft = (lean: number, tall: number): Pose => {
  const body = blank();
  for (const [dx, k, i] of [
    [-3, 0.6, 1],
    [-1, 1, 3],
    [1, 0.8, 2],
    [3, 0.55, 3],
  ] as const)
    body.tube(
      [
        [X + dx * 0.6, Y],
        [X + dx + lean, Y - tall * k],
      ],
      [0.6, 0.5],
      [RAMPS.grass[i + (i === 1 ? 0 : 1)]],
    );
  return { body };
};
const bloom = (petalRamp: Ramp, many: number): Pose => {
  const body = blank();
  for (let i = 0; i < many; i++) {
    const x = X + Math.round(Math.cos(i * 2.4) * (2 + i * 1.5)),
      y = Y + Math.round(Math.sin(i * 2.4) * (1 + i));
    body.rect(x, y + 1, 1, 2, RAMPS.grass[0]);
    body
      .dot(x - 1, y, petalRamp[3])
      .dot(x + 1, y, petalRamp[2])
      .dot(x, y - 1, petalRamp[4])
      .dot(x, y + 1, petalRamp[2])
      .dot(x, y, STRAW[3]);
  }
  return { body };
};
const pebble = (r: number): Pose => ({
  body: blank()
    .ball(X, Y + 1, r + 1, r * 0.7, [RAMPS.grass[0]])
    .ball(X, Y, r, r * 0.76, ASH.slice(1), { edge: RAMPS.grass[0] })
    .ball(X - 1, Y - r * 0.5, r * 0.6, r * 0.35, RAMPS.grass.slice(2)),
});
/** On the edge: bushes in flower, ferns and small mushrooms. */
function rim(kind: number): Pose {
  const body = blank();
  if (kind < 2) {
    for (const [x, y, r] of [
      [-7, -3, 6],
      [7, -3, 6],
      [0, -7, 7],
    ] as const)
      body.ball(X + x, Y + y, r, r * 0.85, kind ? PINK.slice(1) : RAMPS.grass, {
        edge: kind ? PINK[0] : RAMPS.grass[0],
      });
    grain(body, kind ? PINK : RAMPS.grass, 3, 0.25);
    if (!kind)
      for (const [x, y] of [
        [-8, -5],
        [-1, -11],
        [6, -5],
        [1, -4],
      ])
        body.rect(X + x, Y + y, 2, 1, PINK[3]).dot(X + x, Y + y - 1, PINK[4]);
  } else if (kind === 2)
    for (const [dx, dy] of [
      [-11, -3],
      [-8, -9],
      [0, -12],
      [8, -9],
      [11, -3],
    ])
      body.tube(
        [
          [X, Y],
          [X + dx * 0.6, Y + dy * 1.2],
          [X + dx, Y + dy],
        ],
        [1.7, 0.6],
        WOODS.slice(1),
        { edge: WOODS[0] },
      );
  else body.add(mushroomsSmall());
  return { body: body.contour(INK) };
}
function mushroomsSmall(): Sketch {
  const on = blank();
  for (const [x, r] of [
    [-4, 3],
    [3, 4],
  ] as const)
    on.tube(
      [
        [X + x, Y],
        [X + x, Y - r * 1.4],
      ],
      [1.1],
      LINEN.slice(2),
    ).ball(X + x, Y - r * 1.5, r, r * 0.7, PINK.slice(1), { edge: PINK[0] });
  return on;
}

/** What each foot leaves on the ground: grass pressed down, and flowers that were there. */
const print = (): Pose => {
  const ground = blank()
    .ball(X, Y, 34, 21, [SPRING[0]])
    .ball(X + 1, Y + 2, 31, 18, [SPRING[1]]);
  for (const dy of [-13, 0, 13]) ground.ball(X + 33, Y + dy * 0.8, 7, 5, [SPRING[0]]);
  for (let i = 0; i < 14; i++)
    ground.rect(X - 25 + ((i * 37) % 50), Y - 11 + ((i * 17) % 24), 2, 1, i % 3 ? SPRING[2] : PINK[3]);
  return { body: ground };
};
/** And what jumps when it lands. */
const puff = (t: number): Pose => {
  const body = blank();
  burst(body, X, Y - 4, t, {
    angles: around(9, 0.03),
    reach: 46,
    flat: 0.5,
    rise: 16,
    fall: 10,
    size: 5,
    ramp: WOODS.slice(1),
  });
  burst(body, X, Y - 6, t, {
    angles: around(11, 0.07),
    reach: 58,
    flat: 0.55,
    rise: 26,
    fall: 14,
    size: 2.4,
    ramp: PINK.slice(2),
  });
  return { body };
};

/** On the head of the beast: a garland that the trees left on it. It is held by the same point as the head. */
function wreath(): Pose {
  const body = blank();
  for (let i = 0; i < 46; i++) {
    const x = Math.round(20 + ((i * 0.618) % 1) * 84),
      deep = (i * 0.414) % 1;
    const y = Math.round(crest(x) - 4 + deep * (x < 80 ? 17 : 8));
    if (!HEAD.colorAt(y * HEAD.width + x)) continue;
    const ramp = i % 5 === 3 ? STRAW : i % 7 === 2 ? LINEN : PINK;
    if (i % 3 === 0) {
      // A whole flower.
      body
        .ball(x, y + 0.5, 3, 2.6, [ramp[2]])
        .rect(x - 2, y - 2, 2, 2, ramp[4])
        .rect(x + 1, y - 2, 2, 2, ramp[3]);
      body
        .rect(x - 2, y + 1, 2, 2, ramp[3])
        .rect(x + 1, y + 1, 2, 2, ramp[2])
        .rect(x - 1, y - 1, 2, 2, ramp === STRAW ? BARK[1] : STRAW[3]);
    } else
      body
        .dot(x, y, ramp[3])
        .dot(x + 1, y, ramp[4])
        .dot(x + 1, y + 1, ramp[2]);
  }
  // Petals that slid down its snout.
  for (const [x, y] of [
    [112, 57],
    [118, 60],
    [127, 66],
    [137, 68],
    [124, 71],
    [108, 63],
  ])
    body.rect(x, y, 2, 1, PINK[3]).dot(x + 1, y + 1, PINK[2]);
  return { body };
}

const one = { ticks: 1, outline: false } as const;
const loop = (ticks: number) => ({ ticks, loop: true, outline: false }) as const;
export default {
  pack: 'forest',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    trunk: film([trunk(44, 4.6)], one),
    stem: film([trunk(25, 2.6)], one),
    cherry: film(windy(crown(CHERRY, PINK.slice(0, 5), PINK[0], 3), 2.4, 50), loop(11)),
    oak: film(windy(crown(OAK, WOODS, DARK, 9), 2, 60), loop(13)),
    young: film(windy(crown(YOUNG, PINK, PINK[0], 21), 2, 26), loop(9)),
    bush: film([bush(PINK), bush(STRAW), bush(LINEN)], one),
    mushrooms: film([mushrooms()], one),
    menhir: film([stoneOf(30), stoneOf(20)], one),
    reeds: film([reeds(0), reeds(1.6), reeds(0), reeds(-1.6)], loop(8)),
    deer: film([deer(0, 0), deer(0, 1), deer(0, 0), deer(1, 0), deer(1, 2), deer(1, 0)], {
      ticks: [40, 4, 30, 34, 4, 30],
      loop: true,
      outline: false,
    }),
    bird: film([bird(1), bird(0.3), bird(-0.6), bird(0.3)], loop(4)),
    butterfly: film([butterfly(1), butterfly(0.4)], loop(4)),
    petal: film(petals.map(petal), loop(5)),
    firefly: film([firefly(true), firefly(false)], loop(7)),
    tuft: film([tuft(0, 4), tuft(0.8, 5), tuft(-0.8, 4), tuft(0.4, 6)], one),
    bloom: film([bloom(PINK, 4), bloom(STRAW, 3), bloom(LINEN, 4), bloom(PINK, 6)], one),
    pebble: film([pebble(3.4), pebble(2.4)], one),
    rim: film([rim(0), rim(1), rim(2), rim(3)], one),
    print: film([print()], one),
    puff: film([0.1, 0.3, 0.52, 0.72, 0.9].map(puff), { ticks: [2, 3, 3, 3, 3], outline: false }),
    head: film([wreath()], one),
  },
} satisfies EntityDrawing;
