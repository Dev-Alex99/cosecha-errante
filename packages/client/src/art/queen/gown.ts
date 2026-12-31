import { INK, RAMPS, SIGNS, type Color, type Ramp } from '../palette.ts';
import { Pen, clamp, dice, lit, seam, stepOf, type P, type Stage } from './pen.ts';
import { mix } from '../sketch.ts';

// What the Queen of the nest wears: her nest, as a gown of paper with four flounces and somebody looking out of its
// mouths. The nests of the day are pieces of it.

const {
  linen: FRESH,
  stone: STONE,
  stripe: DARK,
  tick: HIDE,
  wasp: FUR,
  maw: MAW,
  locustWing: ROSE,
  leaf: LEAF,
} = RAMPS;
export const PAPER: Ramp = [DARK[1], FUR[0], STONE[0], FUR[1], STONE[1]];

const DRYING: Ramp = [FUR[0], STONE[0], FUR[1], STONE[1], FRESH[3]];

export interface Gown {
  /** From 0 to 1: squashed on the ground, and wider. Below 0, stretched. */
  flat?: number;
  /** How swollen it is, from 0 to 1. */
  full?: number;
  /** Units that its waist is to one side, and its hem, which always gets there later. */
  sway?: number;
  swing?: number;
  /** Of her step, in turns. Without it, all her feet are on the ground. */
  step?: number;
  /** How lit its mouths and its cracks are, from 0 to 1. */
  lit?: number;
  cracks?: number;
  /** How much of it has new paper over the old one, from her hem upwards, from 0 to 1. Over 1 it is drying: almost as the rest. */
  fresh?: number;
  /** Which of its mouths shine green, from the highest one down, for what she has just eaten. */
  fed?: number;
  /** Whoever lives in it: they look, they have their eyes shut or there is nobody. */
  looks?: 'open' | 'shut' | null;
}

/** Where each flounce starts and ends, and how wide it is there. The top one first. */
const TIERS = [
  { from: -61, to: -49, a: 6, b: 15, train: 0 },
  { from: -53, to: -36, a: 13, b: 26, train: 0.02 },
  { from: -41, to: -21, a: 23, b: 34, train: 0.1 },
  { from: -27, to: -4, a: 30, b: 40, train: 0.3 },
] as const;
const TOP = 58;

const tall = ({ flat = 0, full = 0 }: Gown): number => 1 - flat * 0.3 + full * 0.05;
const wide = ({ flat = 0, full = 0 }: Gown): number => 1 + flat * 0.13 + full * 0.09;
/** How far to one side it is at that height, before it is squashed. */
function aside(y: number, { sway = 0, swing = 0 }: Gown): number {
  const up = clamp(-y / TOP, 0, 1.2);
  return up * sway + (1 - up) * swing;
}
/** Where a place of it at rest is now. */
const placed = ([x, y]: P, how: Gown): P => [x * wide(how) + aside(y, how), y * tall(how)];
/** Where her waist comes out. */
export const waistOf = (how: Gown): P => placed([2, -TOP], how);

function flounce(pen: Pen, i: number, how: Gown): void {
  const { cracks = 0, fresh = 0 } = how;
  const { from, to, a, b, train } = TIERS[i];
  const part = (y: number): number => clamp((y - from) / (to - from));
  // Round like a comb of wasps, and longer behind her the lower it is.
  const half = (y: number, side: number): number =>
    mix(a, b, part(y) ** 0.62) * wide(how) * (side < 0 ? 1 + train * part(y) ** 1.6 : 1);
  // Seen a bit from above: what goes around her hangs lower in the middle.
  const sag = (u: number, w: number): number => Math.sqrt(Math.max(0, 1 - u * u)) * w * 0.2;
  const hem = (u: number, w: number): number => {
    const around = Math.asin(clamp(u, -1, 1)) * 3.4;
    const scallop = Math.abs(Math.sin(around * 2.1 + i * 1.3)) * 2.6;
    return to + sag(u, w) - 4 + scallop + (dice(around * 5, i, 4) - 0.5) * 2;
  };
  const [high, broad] = [tall(how), wide(how)];
  pen.paint([-70 * broad, (from - 5) * high, 62 * broad, 11], (x, below) => {
    const y = below / high;
    const d = x - aside(y, how) + 4 - ((-y - 5) / 56) * 7,
      w = half(y, d),
      u = d / w;
    if (Math.abs(u) >= 1 || y < from || y > hem(u, w)) return null;
    const drop = y - sag(u, w);
    // Rows of paper, chewed one after another, that go around her.
    const rows = (drop + Math.sin(Math.asin(u) * 5 + i * 2) * 1.1 + 100) / 3.4,
      row = Math.floor(rows);
    // Each flounce is round on its own: lit where it starts, and in the shade where it goes back under.
    let light = lit(u * 0.96, mix(-0.62, 0.42, part(drop + 4))) - 0.05 + (dice(row, i, 5) - 0.5) * 0.18;
    if (rows - row > 0.7) light -= 0.24;
    if (i > 0 && drop - from < 7) light -= 0.52 * (1 - (drop - from) / 9);
    if (y > hem(u, w) - 1.7) light += 0.5;
    if (cracks > 0) {
      const gap = seam(d, y * 1.2, 11, 31 + i);
      if (gap < cracks * 2) return gap < cracks * 1.1 ? ROSE[2] : ROSE[1];
    }
    if (fresh > 0) {
      // Each piece is a mouthful, stuck askew over the row below.
      const column = Math.floor(Math.asin(u) * 4.5 + row * 0.37),
        when = 0.12 + (-y / TOP) * 0.68 + dice(column, row >> 1, 40 + i) * 0.2;
      if (when < fresh)
        return stepOf(fresh > 1 ? DRYING : FRESH, light + 0.18 + (dice(column, row >> 1, 50 + i) - 0.5) * 0.3);
    }
    return stepOf(PAPER, light);
  });
}

interface Mouth {
  root: P;
  tip: P;
  wide: number;
  eyes?: readonly P[];
}
/** The funnels of the nest that come out of it. The far ones are behind the gown. */
const FAR: readonly Mouth[] = [
  { root: [-15, -46], tip: [-29, -60], wide: 4.6 },
  { root: [24, -32], tip: [40, -45], wide: 4.8, eyes: [[0, 0]] },
];
const NEAR: readonly Mouth[] = [
  { root: [-26, -26], tip: [-41, -35], wide: 6, eyes: [[0, 0]] },
  {
    root: [3, -22],
    tip: [4, -17],
    wide: 9.4,
    eyes: [
      [-3.4, -2],
      [3, 0.6],
    ],
  },
  { root: [15, -42], tip: [17, -42], wide: 3.8 },
];
/** From the highest one down. */
const DOWN = [NEAR[2], FAR[0], FAR[1], NEAR[0], NEAR[1]];

function mouth(pen: Pen, light: Pen, one: Mouth, how: Gown): void {
  const { lit: shine = 0, looks = 'open', fed = 0 } = how;
  const r = one.wide;
  const tip = placed(one.tip, how),
    [x, y] = tip;
  pen
    .tube([placed(one.root, how), tip], [r + 2.2, r], PAPER, { edge: INK, bias: -0.18 })
    .ball(tip, r + 0.9, r * 0.8 + 0.6, PAPER.slice(2), { edge: PAPER[0] })
    .ball([x, y + 0.3], r - 0.9, r * 0.8 - 1, [MAW[0]]);
  // What comes out of it lights up its own mouth, and nothing else.
  const glow = (size: number, ramp: Ramp): void => {
    light.ball([x, y + 0.3], (r - 1) * size, (r * 0.8 - 1) * size, [ramp[1]]);
    light.ball([x, y + 0.5], (r - 2.4) * size, (r * 0.8 - 2.2) * size, [ramp[2]]);
  };
  const green = clamp(fed * DOWN.length - DOWN.indexOf(one));
  if (green > 0) glow(green, LEAF.slice(1));
  else if (shine > 0) glow(shine, ROSE);
  else if (looks)
    for (const [dx, dy] of one.eyes ?? [])
      for (const side of [-1.2, 1]) {
        // On the layer of what shines in both cases: it is what lets the gown be the same picture.
        if (looks === 'open') light.rect([x + dx + side, y + dy], 1, 2, SIGNS.eye);
        else light.rect([x + dx + side, y + dy + 1], 1, 1, HIDE[1]);
      }
}

/** From under the hem: knee, high, and foot. Those of each half step together. */
const LEGS: Readonly<Record<'near' | 'far', readonly { root: P; knee: P; foot: P; half: 0 | 1 }[]>> = {
  far: [
    { root: [-20, -12], knee: [-37, -25], foot: [-43, -9], half: 1 },
    { root: [20, -12], knee: [39, -26], foot: [45, -9], half: 0 },
  ],
  near: [
    { root: [-22, -10], knee: [-46, -31], foot: [-55, 0], half: 0 },
    { root: [22, -10], knee: [45, -32], foot: [55, -1], half: 1 },
    { root: [-12, -6], knee: [-21, -3], foot: [-24, 8], half: 1 },
    { root: [10, -6], knee: [19, -3], foot: [21, 8], half: 0 },
  ],
};
/** Units that a foot goes ahead in a step, and back under her while it holds her. */
export const STRIDE = 9;

function legs(pen: Pen, which: 'near' | 'far', how: Gown): void {
  const { step, full = 0, flat = 0 } = how;
  const near = which === 'near',
    ramp = near ? HIDE.slice(1, 5) : HIDE.slice(0, 3);
  for (const { root, knee, foot, half } of LEGS[which]) {
    // Half of the turn on the ground, going back at the pace of the land, and half in the air.
    const turn = step === undefined ? 0.25 : (step + half * 0.5) % 1;
    const air = turn < 0.5 ? 0 : Math.sin((turn - 0.5) * 2 * Math.PI);
    const ahead = STRIDE * (turn < 0.5 ? 1 - turn * 4 : -Math.cos((turn - 0.5) * 2 * Math.PI));
    const down: P = [foot[0] * (1 + flat * 0.1) + ahead, foot[1] - air * 8];
    const bent: P = [
      knee[0] * (1 + full * 0.06 + flat * 0.14) + ahead * 0.5,
      knee[1] * (1 - flat * 0.25) - full * 3 - air * 6,
    ];
    pen
      .tube([placed(root, how), bent], [2.9, 2], ramp, { edge: INK })
      .tube([bent, down], [2, 0.5], ramp, { edge: INK })
      .ball(bent, 2.4, 2.3, near ? HIDE.slice(2) : HIDE.slice(1, 4));
  }
}

/** With its own contour, because what she does from her waist up goes over it. */
export function gown(stage: Stage, how: Gown = {}): { gown: Pen; light: Pen } {
  const pen = new Pen(stage),
    light = new Pen(stage);
  legs(pen, 'far', how);
  legs(pen, 'near', how);
  for (const one of FAR) mouth(pen, light, one, how);
  for (const i of [3, 2, 1, 0]) flounce(pen, i, how);
  for (const one of NEAR) mouth(pen, light, one, how);
  pen.on.contour();
  return { gown: pen, light };
}

/** One of the colours of the paper, for its pieces. */
export const scrap = (i: number): Color => PAPER[1 + (i % 4)];
