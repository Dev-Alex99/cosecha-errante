import { INK, RAMPS, SIGNS, type Color, type Ramp } from '../palette.ts';
import { mix } from '../sketch.ts';
import { dice, plus, turned, type P, type Pen } from './pen.ts';

// The Queen of the nest from her waist up: a mantis with the ruff of a wasp and a crown of horns. She looks to the right.

const { tick: HIDE, wasp: FUR, linen: BONE } = RAMPS;

/** An arm: where its wrist is from the shoulder, where the blade points and to which side it curves. */
export interface Arm {
  to: P;
  /** In radians from the right, clockwise. */
  blade: number;
  /** From -1 to 1. */
  curl: number;
}
/** What her arms do, the near one and the far one. */
export type Arms = readonly [near: Arm, far: Arm];

export const ARMS = {
  /** In front of her, like somebody who prays. */
  folded: [
    { to: [26, 0], blade: 1.28, curl: 1 },
    { to: [31, -5], blade: 1.2, curl: 1 },
  ],
  /** Half open, ready for whatever comes. */
  ready: [
    { to: [27, 9], blade: -0.15, curl: 1 },
    { to: [36, -4], blade: -0.35, curl: 1 },
  ],
  /** Over her head and wide open, one on each side. */
  high: [
    { to: [-25, -33], blade: -2.55, curl: -1 },
    { to: [25, -33], blade: -0.6, curl: 1 },
  ],
  /** As before, and further back: all the strength of the blow. */
  cocked: [
    { to: [-31, -29], blade: -2.95, curl: -1 },
    { to: [31, -29], blade: -0.2, curl: 1 },
  ],
  /** The near one up against the light, and the other at her chest. */
  against: [
    { to: [22, -32], blade: -1.05, curl: 1 },
    { to: [22, 8], blade: 1.1, curl: 1 },
  ],
  /** Everything falls. */
  limp: [
    { to: [-12, 36], blade: 1.9, curl: -1 },
    { to: [20, 34], blade: 1.4, curl: 1 },
  ],
  /** Behind her: nothing in front of her horns. */
  swept: [
    { to: [-31, 8], blade: 2.75, curl: -1 },
    { to: [-24, 0], blade: 2.95, curl: -1 },
  ],
  /** Against her body, after a blow. */
  guard: [
    { to: [24, 16], blade: 0.25, curl: -0.8 },
    { to: [33, 10], blade: 0.05, curl: -0.8 },
  ],
} as const satisfies Record<string, Arms>;

const armBetween = (a: Arm, b: Arm, t: number): Arm => ({
  to: [mix(a.to[0], b.to[0], t), mix(a.to[1], b.to[1], t)],
  blade: mix(a.blade, b.blade, t),
  curl: mix(a.curl, b.curl, t),
});
export const between = (a: Arms, b: Arms, t: number): Arms => [armBetween(a[0], b[0], t), armBetween(a[1], b[1], t)];

export interface Bust {
  /** Of all of it, in radians: ahead, or back if it is less than 0. */
  lean?: number;
  /** Of the head, besides. */
  nod?: number;
  /** Units that her neck stretches. */
  up?: number;
  arms?: Arms;
  /** The tips of her blades are at these places and not where `arms` says, counted from her feet. */
  nailed?: readonly [near: P | null, far: P | null];
  /** How open her jaws are, from 0 to 1. */
  jaws?: number;
  /** How raised her ruff is, from 0 to 1. */
  ruff?: number;
  eyes?: Color | null;
  /** The horn in the middle is no longer whole. */
  broken?: boolean;
}

const BONES = [21.5, 22] as const;
const BLADE = 29;

/** Where the elbow goes so that the wrist gets there. If it is too far, the wrist stays as close as it can. */
function reach([x, y]: P, [tx, ty]: P, side: number): { elbow: P; wrist: P } {
  const [upper, fore] = BONES;
  const far = Math.hypot(tx - x, ty - y) || 1,
    d = Math.max(8, Math.min(upper + fore - 0.5, far));
  const [ux, uy] = [(tx - x) / far, (ty - y) / far];
  const along = (upper ** 2 - fore ** 2 + d ** 2) / (2 * d),
    out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2)) * side;
  return { elbow: [x + ux * along - uy * out, y + uy * along + ux * out], wrist: [x + ux * d, y + uy * d] };
}

function arm(pen: Pen, near: boolean, shoulder: P, { to, blade, curl }: Arm, nail: P | null | undefined): void {
  const ramp = near ? HIDE.slice(1) : HIDE.slice(0, 4);
  const s = near ? -1 : 1;
  // Nailed to the ground, its wrist is over the tip and its elbow higher than that.
  const target = nail ? plus(nail, [-Math.sign(nail[0] - shoulder[0]) * 7, -25]) : plus(shoulder, to);
  // The elbow hangs, or opens to its own side when the arm goes up.
  const side = nail ? -Math.sign(nail[0] - shoulder[0]) : to[1] < -18 && Math.sign(to[0]) === s ? s : 1;
  const { elbow, wrist } = reach(shoulder, target, side);
  const tip = nail ?? plus(wrist, [Math.cos(blade) * BLADE, Math.sin(blade) * BLADE]);
  const long = Math.hypot(tip[0] - wrist[0], tip[1] - wrist[1]) || 1,
    [ux, uy] = [(tip[0] - wrist[0]) / long, (tip[1] - wrist[1]) / long];
  const bow = nail ? Math.sign(nail[0] - shoulder[0]) * 9 : 12.5 * curl;
  const bend: P = [wrist[0] + ux * long * 0.36 + uy * bow, wrist[1] + uy * long * 0.36 - ux * bow];
  pen
    .tube([wrist, bend, tip], [3.2, 2.8, 0.4], BONE.slice(1), { edge: INK })
    .tube([shoulder, elbow], [3.4, 3], ramp, { edge: INK })
    .tube([elbow, wrist], [3.6, 2.5], ramp, { edge: INK })
    .ball(elbow, 3, 2.9, HIDE.slice(near ? 2 : 1))
    .ball(wrist, 2.7, 2.6, HIDE.slice(near ? 2 : 1));
}

/** Of the fur of a wasp, raised behind her head like that of a queen in a portrait. */
function collar(pen: Pen, [cx, cy]: P, lean: number, ruff: number): void {
  const locks = (from: number, to: number, count: number, long: number, thick: number, ramp: Ramp, dy: number) => {
    for (let i = 0; i < count; i++) {
      const a = mix(from, to, i / (count - 1)) * Math.PI * 2 + lean * 0.8;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const far = long * (0.88 + dice(i, count) * 0.24);
      const [x, y]: P = [cx + 1 + c * 3, cy + dy + s * 2];
      pen.tube(
        [
          [x, y],
          [x + c * far * 0.6, y + s * far * 0.6 - 1],
          [x + c * far, y + s * far * 0.92],
        ],
        [thick * 0.8, thick, 0.5],
        ramp,
        { edge: FUR[0] },
      );
    }
  };
  // Behind her head, and then what falls on her shoulders.
  locks(0.56 - ruff * 0.02, 0.86 + ruff * 0.03, 7, 18 + ruff * 6, 3.6, FUR, -4);
  locks(1.03, 0.47, 11, 12, 3.2, FUR, -1);
  locks(1, 0.5, 8, 7, 2.6, [FUR[1], FUR[2], FUR[3], FUR[3]], -1);
}

/** Those at the sides first, and the one in the middle over them. */
const HORNS = [
  [[-6, -2], [-17, -5], [-23, -16], 2.4],
  [[7, -4], [13, -13], [11, -23], 2.2],
  [[-4, -4], [-13, -14], [-13, -26], 2.8],
  [[2, -5], [2, -18], [-1, -31], 3.1],
] as const;
/** The one in the middle, the longest: what is left of it, and what she loses. */
const [, , , LONGEST] = HORNS;
export function crown(pen: Pen, at: P, angle: number, broken = false): void {
  const on = (p: P): P => plus(at, turned(p, angle));
  for (const horn of HORNS) {
    const [root, bend, tip, thick] = horn;
    if (broken && horn === LONGEST)
      pen.tube(
        [root, [2, -9], [2.4, -14]].map((p) => on(p as P)),
        [thick, thick, 2.2],
        BONE,
        { edge: INK },
      );
    else pen.tube([root, bend, tip].map(on), [thick, thick * 0.8, 0.4], BONE, { edge: INK });
  }
}
/** The piece of that horn that is missing, wherever it is. */
export function lostHorn(pen: Pen, at: P, angle: number): void {
  pen.tube(
    (
      [
        [2.4, 8],
        [2, 0],
        [-1, -13],
      ] as const
    ).map((p) => plus(at, turned(p, angle))),
    [2.3, 2.5, 0.4],
    BONE,
    { edge: INK },
  );
}

function face(pen: Pen, light: Pen, at: P, angle: number, jaws: number, eyes: Color | null): void {
  const on = (x: number, y: number): P => plus(at, turned([x, y], angle));
  // Two hooks that open to the sides, and what there is between them.
  if (jaws > 0.35) pen.ball(on(11, 8), 3.4 + jaws * 1.6, 2.6 + jaws * 2, [RAMPS.maw[0]], { edge: INK });
  for (const [s, ramp] of [
    [1, BONE.slice(0, 4)],
    [-1, BONE.slice(1)],
  ] as const)
    pen.tube(
      [on(7 - s * 2, 4), on(13 + s * (1.5 + jaws * 6), 7 + jaws * 2), on(11 + s * (1.5 + jaws * 2.5), 15 - jaws)],
      [2.4, 1.9, 0.5],
      ramp,
      { edge: INK },
    );
  pen
    .tube([on(-5, -2), on(5, -1), on(12, 7)], [7.6, 6.6, 3], HIDE.slice(1), { edge: INK })
    .tube([on(-6, -7), on(3, -7), on(9, -1)], [0.8, 0.7], [HIDE[4]]);
  // Slanted, big, and a line under each one if they are shut.
  for (const [dx, dy, w] of [
    [0.6, -0.4, 4],
    [8, 0.6, 3],
  ]) {
    const [x, y] = on(dx, dy);
    pen.rect([x - 2, y - 2], w + 2, 5, HIDE[0]);
    if (eyes) light.rect([x - 1, y], w, 2, eyes).rect([x - 2, y - 1], w - 1, 1, eyes);
    else pen.rect([x - 1, y + 1], w, 1, HIDE[2]);
  }
}

/** `waist`: where she comes out of the gown. Gives back where her head is. */
export function bust(pen: Pen, light: Pen, waist: P, how: Bust = {}): { head: P; angle: number } {
  const { lean = 0, nod = 0, up = 0, arms = ARMS.folded, nailed, jaws = 0.2, ruff = 0, eyes = SIGNS.eye, broken } = how;
  const angle = lean * 0.9 + nod;
  const chest = plus(waist, turned([3, -16 - up * 0.4], lean)),
    head = plus(chest, turned([9, -14 - up * 0.6], lean * 1.05 + nod * 0.35));
  const middle = plus(waist, turned([0, -8], lean * 0.4));
  arm(pen, false, plus(chest, turned([4, 2], lean)), arms[1], nailed?.[1]);
  // Her waist, thin, with rings.
  pen.tube([plus(waist, [0, 2]), middle, chest], [5.4, 4, 6.6], HIDE, { edge: INK, bias: -0.08 });
  for (const i of [0, 1, 2]) {
    const [x, y] = plus(waist, turned([0, -2 - i * 3.4], lean * 0.5));
    pen.tube(
      [
        [x - 4, y - 0.4],
        [x + 4, y + 0.4],
      ],
      [0.5, 0.5],
      [HIDE[1]],
    );
  }
  collar(pen, chest, lean, ruff);
  crown(pen, head, angle, broken);
  face(pen, light, head, angle, jaws, eyes);
  arm(pen, true, plus(chest, turned([-1, 4], lean)), arms[0], nailed?.[0]);
  return { head, angle };
}
