import { INK, RAMPS, type Color, type Ramp } from '../palette.ts';
import { dice, noise, stepOf, type P } from './pen.ts';
import {
  start,
  area,
  box,
  boards,
  thatch,
  beam,
  shade,
  window,
  ivy,
  rubble,
  scaffold,
  crate,
  type Stage,
  type Built,
} from './walls.ts';

const {
  ash: ASH,
  root: WOOD,
  straw: STRAW,
  linen: LINEN,
  silk: BRICK,
  spring: MOSS,
  blossom: PINK,
  wetSoil: BLACK,
} = RAMPS;

const barnFront = (w: number, high: number): P[] => [
  [-w, 0],
  [-w, -high],
  [-w * 0.66, -high - w * 0.62],
  [0, -high - w * 0.98],
  [w * 0.66, -high - w * 0.62],
  [w, -high],
  [w, 0],
];

/**
 * The granary: the biggest one, red, with a roof of two slopes and doors with a cross. Its silo says how full it is. Its
 * first level, `shed`, has none, and most of its roof is still to be thatched.
 */
export function granary(stage: Stage | 'shed'): Built {
  const b = start();
  const { body: pen, ground } = b;
  const W = 34,
    HIGH = 34,
    DEEP = 26;
  const RED: Ramp = [BRICK[0], BRICK[0], '#9c3a30', BRICK[1], BRICK[2]];
  shade(ground, -W, W + (stage === 'done' ? 30 : 4), DEEP);
  const front = barnFront(W, HIGH);
  const cross = (x0: number, y0: number, x1: number, y1: number, color: Color): void => {
    pen
      .tube(
        [
          [x0 + 1, y0 + 1],
          [x1 - 1, y1 - 1],
        ],
        [0.9],
        [color],
      )
      .tube(
        [
          [x1 - 1, y0 + 1],
          [x0 + 1, y1 - 1],
        ],
        [0.9],
        [color],
      );
  };
  if (stage === 'ruin') {
    // What stands is the skeleton: its shape says what it was.
    area(pen, box(-W, -DEEP, W, 0), (x, y) =>
      noise(x + 80, y + 80, 6) > 0.5 ? MOSS[1] : BLACK[1 + (noise(x, y + 40, 3) > 0.5 ? 1 : 0)],
    );
    const rib = (dy: number, dark: boolean, skip: readonly number[]): void =>
      front.forEach((p, i) => {
        if (i === 0 || skip.includes(i)) return;
        beam(pen, [front[i - 1][0], front[i - 1][1] + dy], [p[0], p[1] + dy], 2, dark ? BLACK : WOOD);
      });
    rib(-DEEP, true, [5]);
    rib(-DEEP / 2, true, [2, 3]);
    area(
      pen,
      [
        [-W, 0],
        [-W, -30],
        [-W + 5, -34],
        [-W + 9, -22],
        [-W + 15, -26],
        [-W + 20, -10],
        [-W + 24, -13],
        [-W + 25, 0],
      ],
      boards(RED, 0.3, 2),
    );
    area(
      pen,
      [
        [W, 0],
        [W, -21],
        [W - 6, -16],
        [W - 9, -19],
        [W - 13, -6],
        [W - 15, 0],
      ],
      boards(RED, 0.2, 3),
    );
    rib(0, false, [4]);
    beam(pen, [-W * 0.66, -HIGH - W * 0.62], [W * 0.5, -HIGH - W * 0.5], 1.4);
    // One of its doors, on the ground, and the other one hangs.
    area(
      pen,
      [
        [-9, 4],
        [12, 1],
        [17, 9],
        [-4, 13],
      ],
      boards(RED, 0.45, 4),
    );
    pen
      .tube(
        [
          [-7, 5],
          [15, 9],
        ],
        [0.9],
        [LINEN[3]],
      )
      .tube(
        [
          [-3, 12],
          [12, 2],
        ],
        [0.9],
        [LINEN[3]],
      );
    area(
      pen,
      [
        [-8, 0],
        [-10, -26],
        [2, -24],
        [2, 1],
      ],
      boards(RED, 0.35, 5),
    );
    pen
      .tube(
        [
          [-8, -1],
          [1, -23],
        ],
        [0.9],
        [LINEN[3]],
      )
      .tube(
        [
          [-9, -24],
          [1, 0],
        ],
        [0.9],
        [LINEN[3]],
      );
    beam(pen, [20, 6], [44, -8], 1.8);
    rubble(pen, 28, 3, 30, 8, ASH, 3);
    ivy(pen, [-W, -2], [-W + 2, -34], 9, 4);
    ivy(pen, [W * 0.66, -HIGH - W * 0.62 - 4], [W + 1, -HIGH], 6, 8);
    ivy(pen, [W - 2, 0], [W + 4, -14], 5, 6);
    // The foot of the silo that there was.
    pen.ball(W + 16, -6, 14, 7, [ASH[1]], { edge: INK }).ball(W + 16, -7, 11, 5, [BLACK[1]]);
    ivy(pen, [W + 6, -3], [W + 28, -3], 5, 12);
    return b;
  }
  const done = stage === 'done',
    shed = stage === 'shed';
  const silo = (tall: number, roofed: boolean): void => {
    const x = W + 15;
    ground.ball(x + 6, 0, 18, 7, [RAMPS.woods[0]]);
    pen.paint(
      [x - 14, -tall - 8, x + 14, 6],
      (u, v) => {
        const n = (u - x) / 13;
        if (Math.abs(n) > 1) return null;
        const sag = Math.sqrt(1 - n * n) * 4.5;
        if (v > sag - 2 || v < -tall + sag) return null;
        const board = Math.floor((Math.asin(n) + 2) * 5.2);
        const hoop = Math.floor(v - sag + 200) % 15 < 2;
        const l = 0.42 - n * 0.62 + (dice(board, 7) - 0.5) * 0.2;
        return hoop ? stepOf(ASH.slice(0, 4), l) : stepOf([WOOD[0], WOOD[1], WOOD[2], WOOD[3], STRAW[3]], l);
      },
      INK,
    );
    if (roofed) {
      pen.paint(
        [x - 18, -tall - 24, x + 18, -tall + 10],
        (u, v) => {
          const t = (v + tall + 22) / 22;
          const half = 16.5 * Math.min(1, t * 1.02);
          const n = (u - x) / half;
          if (t < 0 || Math.abs(n) > 1 || v > -tall + Math.sqrt(1 - n * n) * 5) return null;
          return thatch(STRAW, 0.5 - n * 0.5, 9)(u + n * 6, v);
        },
        INK,
      );
      pen.ball(x, -tall - 22, 2.2, 2.4, STRAW, { edge: INK });
    } else {
      pen.ball(x, -tall, 13, 5, [BLACK[0]], { edge: WOOD[3] });
      pen.ball(x, -tall + 1.6, 10, 3, [STRAW[2]]);
      for (const dx of [-10, 0, 10]) beam(pen, [x + dx, -tall - 1], [x + dx * 0.4, -tall - 15], 1, WOOD.slice(1));
    }
    window(b, x - 1, -tall * 0.62, 5, 6, done);
  };
  // The roof goes back from the front: what is seen of it is over its edge.
  const roof = front.slice(1, 6);
  const over = roof.map(([x, y], i) => [x * 1.07, y - (i === 0 || i === 4 ? 0 : 1.5)] as P);
  const slopes: readonly (readonly [number, number])[] = [
    [0, 0.42],
    [1, 0.72],
    [2, 0.36],
    [3, 0.06],
  ];
  for (const [i, light] of slopes)
    area(
      pen,
      [over[i], [over[i][0], over[i][1] - DEEP], [over[i + 1][0], over[i + 1][1] - DEEP], over[i + 1]],
      done || i < (shed ? 1 : 2)
        ? thatch(STRAW, light, i)
        : (x, y) => ((x + y + 300) % 7 < 2.2 ? WOOD[3] : (y + 300) % 9 < 2 ? WOOD[2] : BLACK[1]),
    );
  if (done) {
    // Mended with what there was, and a cock that knows where the wind comes from.
    pen.poly(
      [
        [-22, -72],
        [-13, -78],
        [-9, -70],
        [-18, -65],
      ],
      PINK[1],
      { edge: WOOD[1] },
    );
    beam(pen, [0, -HIGH - W * 0.98 - DEEP], [0, -HIGH - W * 0.98 - DEEP - 12], 0.6, ASH);
    pen.ball(1, -HIGH - W * 0.98 - DEEP - 14, 4, 2.6, [STRAW[2], STRAW[3], STRAW[4]], { edge: INK }).poly(
      [
        [-6, -HIGH - W - DEEP - 20],
        [-1, -HIGH - W - DEEP - 15],
        [-2, -HIGH - W - DEEP - 11],
      ],
      STRAW[3],
      { edge: INK },
    );
  }
  area(pen, front, boards(RED, 0.42, 1));
  // The shade of the eaves, and the frame.
  area(
    pen,
    [
      [-W, -HIGH],
      [-W * 0.66, -HIGH - W * 0.62],
      [0, -HIGH - W * 0.98],
      [W * 0.66, -HIGH - W * 0.62],
      [W, -HIGH],
      [W * 0.62, -HIGH - W * 0.55],
      [0, -HIGH - W * 0.86],
      [-W * 0.62, -HIGH - W * 0.55],
    ],
    boards(RED, -0.05, 1),
    undefined,
  );
  over.forEach((p, i) => i > 0 && pen.tube([over[i - 1], p], [2.1], [LINEN[2], LINEN[3], LINEN[4]], { edge: INK }));
  pen.poly(box(-W, -HIGH - 1, W, -HIGH + 1.5), LINEN[3], { edge: BRICK[0] });
  for (const x of [-W + 1.2, W - 1.2]) pen.poly(box(x - 1.2, -HIGH, x + 1.2, 0), LINEN[3], { edge: BRICK[0] });
  // The big doors, open when it works.
  if (done) {
    area(pen, box(-15, -28, 15, 0), (x, y) =>
      y > -13 + noise(x + 60, 5, 6) * 9 - 5 ? stepOf(STRAW, 0.1 + noise(x + 50, y + 50, 3) * 0.7) : BLACK[0],
    );
    area(b.glow, box(-14, -27, 14, -15), (x, y) => (noise(x + 60, 5, 6) * 9 - 18 > y ? null : null), undefined);
    for (const s of [-1, 1]) {
      area(
        pen,
        [
          [s * 15, -28],
          [s * 26, -25],
          [s * 26, 3],
          [s * 15, 0],
        ],
        boards(RED, 0.5, 6),
      );
      pen
        .tube(
          [
            [s * 16, -26],
            [s * 25, 1],
          ],
          [0.9],
          [LINEN[3]],
        )
        .tube(
          [
            [s * 25, -23],
            [s * 16, -1],
          ],
          [0.9],
          [LINEN[3]],
        );
    }
    b.lights.push({ x: 0, y: 4, radius: 60, color: STRAW[3] });
  } else {
    for (const s of [-1, 1]) {
      const [x0, x1] = s < 0 ? [-15, 0] : [0, 15];
      area(pen, box(x0, -28, x1, 0), boards(RED, 0.62, 6 + s));
      cross(x0, -28, x1, 0, LINEN[3]);
      cross(x0, -28, x1, 0, LINEN[3]);
    }
    pen.poly(box(-16, -30, 16, -28), LINEN[3], { edge: INK });
  }
  // The loft, with its hay and the pole that lifts the sacks.
  area(
    pen,
    box(-7, -55, 7, -42),
    (x, y) =>
      !shed && y > -50 + noise(x + 70, 9, 4) * 5 ? stepOf(STRAW, 0.2 + noise(x + 50, y + 90, 2.5) * 0.7) : BLACK[0],
    LINEN[3],
  );
  beam(pen, [0, -60], [0, -57], 1.2);
  pen.tube(
    [
      [0, -57],
      [0, -36],
    ],
    [0.5],
    [LINEN[2]],
  );
  if (done)
    pen.ball(0, -33, 4.4, 5, LINEN, { edge: INK }).tube(
      [
        [-2, -37],
        [2, -37],
      ],
      [0.7],
      [WOOD[1]],
    );
  if (done) {
    window(b, -24, -45, 5, 6);
    window(b, 24, -45, 5, 6);
    silo(66, true);
    // What comes out of it every day.
    for (const [x, y] of [
      [-30, 5],
      [-41, 8],
      [-36, -2],
    ])
      crate(pen, x, y, x === -36 ? 1 : x === -30 ? 0 : 2);
  } else if (shed) {
    // Where the silo will go, and what it will be made of.
    ground.ball(W + 22, 0, 20, 7, [RAMPS.woods[0]]);
    pen.ball(W + 16, -4, 14, 6, [ASH[2]], { edge: INK }).ball(W + 16, -5, 11, 4, [RAMPS.soil[2]]);
    for (const [dy, dx] of [
      [4, 0],
      [1, 3],
      [-2, 1],
    ])
      beam(pen, [W + 6 + dx, dy + 3], [W + 34 + dx, dy], 1.5, WOOD.slice(1));
    beam(pen, [-W - 5, 5], [-W + 3, -40], 1.1, WOOD.slice(1));
    beam(pen, [-W + 2, 5], [-W + 10, -40], 1.1, WOOD.slice(1));
    for (let i = 0; i < 6; i++)
      beam(pen, [-W - 4 + i * 1.3, -2 - i * 7], [-W + 3 + i * 1.3, -2 - i * 7], 0.7, WOOD.slice(1));
  } else {
    silo(40, false);
    scaffold(pen, W + 1, W + 32, 58, 3);
    crate(pen, -28, 6, 0);
  }
  return b;
}
