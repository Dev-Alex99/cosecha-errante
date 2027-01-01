import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import {
  around,
  blaze,
  buried,
  burst,
  cycle,
  film,
  shadow,
  sparks,
  star,
  struckDown,
  wave,
  whole,
  type Pose,
} from '../parts.ts';
import { Sketch } from '../sketch.ts';

// A dome of hard paper with funnels and one big hole, from which something looks out.

const SIZE = { width: 56, height: 46 };
const [X, Y] = [28, 38];
const { stone: STONE, stripe: DARK, tick: HIDE, maw: MAW } = RAMPS;
const PAPER = [DARK[1], RAMPS.wasp[0], STONE[0], RAMPS.wasp[1], STONE[1]];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** The funnels on its back: where each one starts and ends, and how wide its mouth is. The far ones first. */
const FUNNELS = [
  { from: [2, 17], to: [3, 24], wide: 3 },
  { from: [-7, 14], to: [-12, 20], wide: 3.4 },
  { from: [8, 13], to: [14, 17], wide: 3 },
] as const;
const HOLE = { x: X + 1, y: Y - 8 };

interface Doing {
  /** Pixels that it is wider, as if it breathed. */
  full?: number;
  /** Pixels that its top is to one side. */
  bent?: number;
  /** Which eyes look out, or none. */
  eyes?: readonly number[];
  /** From 0 to 1: how lit its cracks are. */
  cracked?: boolean;
}
const LOOKS = [
  [-2, 0],
  [2, -2],
] as const;

function nest({ full = 0, bent = 0, eyes = [], cracked = false }: Doing = {}): Required<Pose> {
  const body = blank(),
    glow = blank();
  // It is stuck to the ground, which it has eaten around it.
  for (const side of [-1, 1])
    body.tube(
      [
        [X + side * 8, Y - 3],
        [X + side * 13, Y - 2],
        [X + side * 16, Y],
      ],
      [2.4, 0.8],
      PAPER.slice(0, 3),
    );
  const dome = { x: X + bent * 0.4, y: Y - 9, rx: 13.5 + full, ry: 10.5 + full * 0.6 };
  for (const { from, to, wide } of FUNNELS) {
    const [x, y] = [X + to[0] + bent, Y - to[1] - full];
    body.tube(
      [
        [X + from[0], Y - from[1]],
        [x, y],
      ],
      [wide + 1.6, wide],
      PAPER,
      { edge: INK, bias: -0.22 },
    );
    body
      .ball(x, y - 0.5, wide + 0.6, wide * 0.7, PAPER.slice(2))
      .ball(x, y - 0.5, wide - 0.8, wide * 0.7 - 0.9, [MAW[0]]);
  }
  // Rows of scales, each one half a scale from the last.
  const scales = blank().ball(dome.x, dome.y, dome.rx, dome.ry, PAPER, { bias: -0.22 });
  body.ball(dome.x, dome.y, dome.rx, dome.ry, [PAPER[1]], { edge: INK }).add(
    scales.repaint((color, px, py) => {
      const row = Math.floor((py - dome.y + 40) / 4),
        line = Math.floor(py - dome.y + 40) % 4;
      const across = (Math.floor(px - dome.x + 60) + (row % 2) * 3) % 6;
      const dark = line === 3 ? across !== 0 && across !== 5 : line === 2 && (across === 0 || across === 5);
      return dark ? PAPER[Math.max(0, PAPER.indexOf(color as (typeof PAPER)[number]) - 1)] : color;
    }),
  );
  body
    .ball(HOLE.x, HOLE.y, 5.8 + full * 0.5, 5.4, PAPER.slice(2), { edge: PAPER[0] })
    .ball(HOLE.x, HOLE.y + 0.5, 4.4 + full * 0.5, 4, [MAW[0]]);
  for (const i of eyes) {
    const [dx, dy] = LOOKS[i];
    glow.rect(HOLE.x + dx - 1, HOLE.y + dy, 1, 2, SIGNS.eye).rect(HOLE.x + dx + 1, HOLE.y + dy, 1, 2, SIGNS.eye);
  }
  if (cracked)
    for (const [x, y] of [
      [-8, -5],
      [-7, -6],
      [-7, -7],
      [-6, -8],
      [8, -11],
      [7, -12],
      [7, -13],
      [6, -14],
    ])
      body.rect(X + x, Y + y, 1, 1, INK);
  return { ground: shadow(blank(), X, Y, 16 + full), body, glow };
}

/** Its lower half, with a ragged edge, and what still moves inside. */
function open(turn: number): Pose {
  const body = blank(),
    glow = blank();
  for (const side of [-1, 1])
    body.tube(
      [
        [X + side * 8, Y - 3],
        [X + side * 13, Y - 2],
        [X + side * 16, Y],
      ],
      [2.4, 0.8],
      PAPER.slice(0, 3),
    );
  // The far side of the edge, the inside and then the near side.
  for (const [x, tall] of [
    [-9, 6],
    [-4, 9],
    [2, 7],
    [8, 10],
  ])
    body.poly(
      [
        [X + x - 3.5, Y - 8],
        [X + x, Y - 8 - tall],
        [X + x + 3.5, Y - 8],
      ],
      PAPER[1],
    );
  body.ball(X, Y - 8, 11.5, 5, [MAW[0]]);
  const y = Y - 9 + wave(turn) * 1.3;
  body
    .ball(X - 3 + wave(turn + 0.25) * 2, y, 3.6, 3, HIDE.slice(0, 3))
    .ball(X + 5, Y - 8 - wave(turn), 3, 2.6, HIDE.slice(0, 2));
  glow
    .rect(X - 4 + wave(turn + 0.25) * 2, y - 1, 1, 2, SIGNS.eye)
    .rect(X - 2 + wave(turn + 0.25) * 2, y - 1, 1, 2, SIGNS.eye);
  body.repaint((color, px, py) =>
    ((px + 0.5 - X) / 11.5) ** 2 + ((py + 0.5 - Y + 8) / 5) ** 2 > 1 && py > Y - 8 ? null : color,
  );
  const near = blank()
    .ball(X, Y - 5.5, 13, 6, PAPER, { bias: -0.05 })
    .repaint((color, px, py) =>
      py + 0.5 < Y - 5 - [0, 1.5, 3, 1, 0, 2, 0.5, 3, 1.5][Math.abs(px - X + 60) % 9] ? null : color,
    );
  body.add(near, 0, 0, { edge: DARK[0] });
  return { ground: shadow(blank(), X, Y, 16), body, glow };
}

const chunks = (on: Sketch, t: number, size: number): Sketch =>
  burst(on, X, Y - 13, t, {
    angles: around(10, 0.04),
    reach: 24,
    flat: 0.7,
    fall: 8,
    rise: 6,
    size,
    ramp: PAPER,
  });

/** It grows out of the soil, which jumps. */
function growing(under: number, crumbs: number, how: Doing): Pose {
  const { body, glow } = nest(how);
  const out = burst(buried(blank().add(body, 0, under), Y + 1), X, Y - 1, crumbs, {
    angles: [0.53, 0.6, 0.68, 0.76, 0.84, 0.91, 0.97],
    reach: 20,
    fall: 9,
    size: 2.2,
    ramp: RAMPS.soil,
  });
  return {
    ground: shadow(blank(), X, Y, 16 - under * 0.3),
    body: out,
    glow: buried(blank().add(glow, 0, under), Y + 1),
  };
}

/** A stone against it: a cold spark and nothing else. */
const ping = (t: number): Pose =>
  t === 0
    ? { glow: star(star(blank(), X - 7, Y - 14, 5, STONE[1], 1), X - 7, Y - 14, 2, SIGNS.spark, 1) }
    : {
        glow: burst(blank(), X - 7, Y - 14, t, {
          angles: [0.5, 0.62, 0.72, 0.84],
          reach: 9,
          fall: 5,
          size: 1.2,
          ramp: STONE,
        }),
      };

const blown = nest({ full: 2.5, cracked: true });

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** It breathes, and different ones look out. */
    shut: film(
      [nest({ eyes: [0] }), nest({ full: 0.5, eyes: [0, 1] }), nest({ full: 1, eyes: [1] }), nest({ full: 0.5 })],
      { ticks: [16, 6, 14, 5], loop: true },
    ),
    open: film(cycle(4, open), { ticks: 4, loop: true }),
    birth: film(
      [
        growing(22, 0.3, {}),
        growing(12, 0.45, { bent: -1.5 }),
        growing(4, 0.65, { bent: 1.5, full: -1 }),
        growing(0, 0.85, { full: 1.5 }),
        nest({ eyes: [0] }),
      ],
      { ticks: [3, 3, 3, 3, 3] },
    ),
    hurt: film(sparks(blank, X + 1, Y - 13, 11), { ticks: 2, outline: false }),
    ping: film([0, 0.4, 0.85].map(ping), { ticks: [1.5, 1.5, 2], outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-9, 9, 11],
        [8, 7, 10],
        [0, 18, 16],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    burst: film(
      [
        whole(blown),
        struckDown(nest({ full: 3 })),
        ...[0.2, 0.5, 0.85].map((t) => {
          const { ground, body } = whole(open(t));
          return { ground, body: chunks(body!, t, 4.4) };
        }),
      ],
      { ticks: [2, 2, 2, 3, 4], pack: 'day' },
    ),
  },
} satisfies EntityDrawing;
