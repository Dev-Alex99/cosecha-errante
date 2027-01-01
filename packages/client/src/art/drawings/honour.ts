import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { shadow, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The plant that gives the group a hat: it comes up beside them, its bud swells, and out of its flower the hat leaps. It
// leans to one side, so that two of them are a single plant with two flowers.

const SIZE = { width: 64, height: 64 };
const X = 26,
  Y = 56;
const STALK = RAMPS.leaf.slice(0, 4);
/** They take the colour of the hat. */
const PETALS = RAMPS.team;
const EDGE = { edge: INK } as const;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
/** Where its flower is when it has grown, from its foot. The hat leaps from there: see `FLOWER` (entities/honours.ts). */
const TOP = { x: 12, up: 30 } as const;

interface Moment {
  /** How much of the stalk is out. */
  grown: number;
  /** How big the bud is, and how open. */
  bud: number;
  open: number;
  /** How much it hangs once it has given what it had. */
  hangs?: number;
  flash?: true;
}
function plant({ grown, bud, open, hangs = 0, flash }: Moment): Record<'ground' | 'body' | 'team' | 'glow', Sketch> {
  const ground = blank(),
    body = blank(),
    team = blank(),
    glow = blank();
  shadow(ground, X, Y, 4 + 5 * grown);
  const at = (t: number): [number, number] => [
    X + TOP.x * grown * t ** 1.6 + hangs * 7 * t ** 3,
    Y - TOP.up * grown * Math.sin(t * Math.PI * 0.5) + hangs * 16 * t ** 4,
  ];
  // The earth that it pushes aside.
  for (const k of [-5, 0, 5]) body.ball(X + k, Y - 0.5, 3, 1.8, RAMPS.soil.slice(0, 3), EDGE);
  body.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), [2, 1.2], STALK, EDGE);
  for (const [t, side] of [
    [0.3, -1],
    [0.55, 1],
  ] as const) {
    if (grown < t + 0.15) continue;
    const [x, y] = at(t),
      long = 8 * grown;
    body.tube(
      [
        [x, y],
        [x + side * long * 0.6, y - 3],
        [x + side * long, y - 1 + hangs * 4],
      ],
      [1.4, 2.4, 0.5],
      STALK,
      EDGE,
    );
  }
  const [x, y] = at(1);
  if (open > 0) {
    const reach = 4 + 5 * open;
    for (let i = 0; i < 7; i++) {
      const turn = (i / 7 - 0.25) * Math.PI * 2;
      team.ball(x + Math.cos(turn) * reach, y - 2 + Math.sin(turn) * reach * 0.8, 4, 3.4, PETALS, EDGE);
    }
    glow.ball(x, y - 2, 3.4, 2.8, RAMPS.straw.slice(1));
  } else if (bud > 0) {
    team.ball(x, y - 1 - bud * 5, 2 + bud * 4, 2 + bud * 5.5, PETALS, EDGE);
    for (const side of [-1, 1])
      // Its leaves, over it.
      glow.tube(
        [
          [x, y + 1],
          [x + side * (1.5 + bud * 3.4), y - bud * 2],
          [x + side * (1 + bud * 2.4), y - 2 - bud * 6],
        ],
        [1.8, 1.4, 0.6],
        STALK,
        EDGE,
      );
  }
  if (flash) star(glow, Math.round(x), Math.round(y - 2), 13, SIGNS.flash, 4);
  return { ground, body, team, glow };
}

/** What lasts each one, in ticks: it opens with the twelfth. */
const MOMENTS: readonly (readonly [ticks: number, of: Moment])[] = [
  [3, { grown: 0.12, bud: 0, open: 0 }],
  [3, { grown: 0.3, bud: 0, open: 0 }],
  [3, { grown: 0.55, bud: 0, open: 0 }],
  [4, { grown: 0.8, bud: 0.1, open: 0 }],
  [4, { grown: 1, bud: 0.25, open: 0 }],
  [6, { grown: 0.97, bud: 0.45, open: 0 }],
  [6, { grown: 1, bud: 0.65, open: 0 }],
  [5, { grown: 0.96, bud: 0.85, open: 0 }],
  [4, { grown: 1, bud: 1, open: 0 }],
  [4, { grown: 0.94, bud: 0.9, open: 0 }],
  [3, { grown: 1, bud: 1.1, open: 0 }],
  [3, { grown: 1.04, bud: 1, open: 0.5, flash: true }],
  [4, { grown: 1, bud: 1, open: 1 }],
  [46, { grown: 0.98, bud: 1, open: 0.9 }],
  [6, { grown: 0.9, bud: 1, open: 0.6, hangs: 0.4 }],
  [6, { grown: 0.7, bud: 1, open: 0.3, hangs: 0.8 }],
  [5, { grown: 0.4, bud: 0.4, open: 0, hangs: 0.6 }],
  [4, { grown: 0.15, bud: 0, open: 0 }],
];
const ALL = MOMENTS.map(([, of]) => plant(of));

const drawing: EntityDrawing = {
  pack: 'guests',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    grows: {
      ticks: MOMENTS.map(([ticks]) => ticks),
      ground: ALL.map(({ ground }) => ground),
      body: ALL.map(({ body }) => body),
      team: ALL.map(({ team }) => team),
      glow: ALL.map(({ glow }) => glow),
    },
  },
};
export default drawing;
