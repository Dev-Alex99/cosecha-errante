import { INK, RAMPS, type Color, type Ramp } from './palette.ts';
import { wave } from './parts.ts';
import { lid } from './plants.ts';
import { Sketch } from './sketch.ts';

// A turnip, on its plant, on the ground, in the air, carved or swimming under the soil.

const { linen: PALE, leaf: LEAF, maw: MAW, fire: FIRE, soil: SOIL } = RAMPS;
/** Coral: the pinks of a real one turn at night into the violet of the parasites. */
export const ROSE = [RAMPS.chili[1], RAMPS.heart[2], RAMPS.heart[3], RAMPS.heart[4], RAMPS.linen[4]] as const;

interface Root {
  /** The middle of its round part. */
  x: number;
  y: number;
  r: number;
  /** From there to its tip. */
  long: number;
  /** How much taller than wide it gets, being 1 as it is. */
  stretch?: number;
  /** Pixels that its tip is to one side. */
  bend?: number;
  ramp?: Ramp;
}

/** White under the ground, and rosy where the sun has touched it. */
export function root(
  on: Sketch,
  { x, y, r, long, stretch = 1, bend = 0, ramp = PALE }: Root,
  cut?: (one: Sketch) => void,
): Sketch {
  const one = new Sketch(on.width, on.height);
  one.tube(
    [
      [x, y + r * 0.3],
      [x + bend * 0.3, y + r * 0.7 + long * 0.35],
      [x + bend, y + r * 0.6 + long],
    ],
    [r * 0.75, r * 0.34, 0.6],
    ramp,
  );
  one.ball(x, y, r, r * 0.84 * stretch, ramp, { bias: 0.05 });
  const steps = ramp as readonly Color[];
  one.repaint((color, px, py) => {
    const edge = y - r * 0.02 + Math.sin(px * 1.3) * 0.9 - Math.abs(px - x) * 0.12;
    return py < edge ? ROSE[Math.max(0, Math.min(4, steps.indexOf(color) - 1))] : color;
  });
  cut?.(one);
  return on.add(one, 0, 0, { edge: INK });
}

const FRONDS = [
  [-12, 6],
  [12, 7],
  [-9, 14],
  [9, 15],
  [0, 18],
] as const;
interface Crown {
  /** Pixels that its top is to one side. */
  lean?: number;
  /** Where its leaves are in their swing, from 0 to 1. Without it they are still. */
  late?: number;
  /** How far they have fallen to the sides, from 0 to 1. Less than 0, they reach up. */
  droop?: number;
  /** How many of them are left. */
  left?: number;
  ramp?: Ramp;
}
/** Broad leaves with a pale rib, all from one point. */
export function crown(
  on: Sketch,
  x: number,
  y: number,
  size: number,
  { lean = 0, late, droop = 0, left = FRONDS.length, ramp = LEAF }: Crown = {},
): Sketch {
  FRONDS.slice(0, left).forEach(([side, tall], i) => {
    const drag = late === undefined ? 0 : wave(late + i * 0.15) * 1.6,
      out = side * size * (1 + droop * 0.35),
      high = tall * size * (1 - droop * 0.75);
    const tip = [x + out + lean + drag, y - high] as const,
      bend = [x + out * 0.35 + lean * 0.4, y - tall * size * (0.9 - Math.max(0, droop) * 0.45)] as const;
    on.tube([[x, y + 1], bend, tip], [size, 4.6 * size, 0.8], ramp.slice(0, i < 2 ? 4 : 5), { edge: INK });
    on.tube([[x, y], bend, [tip[0] * 0.8 + bend[0] * 0.2, tip[1] * 0.8 + bend[1] * 0.2]], [0.5, 0.5], [ramp.at(-1)!]);
  });
  return on;
}

interface Grin {
  x: number;
  y: number;
  size: number;
  /** How open its eyes are and its mouth, from 0 to 1. */
  open: number;
  mouth: number;
  /** Null while there are none, and `dizzy` while they go round: where they are in their turn. */
  eyes: Color | null;
  dizzy?: number;
}
/** Sly: narrow eyes, close to each other, and a smile from side to side. */
export function grin(body: Sketch, glow: Sketch, { x, y, size, open, mouth, eyes, dizzy }: Grin): void {
  for (const side of [-1, 1]) {
    const ex = x + side * 3.6 * size;
    body.ball(ex, y, 2.9 * size, (dizzy === undefined ? 2.5 : 2.9) * size, [MAW[0]]);
    if (dizzy !== undefined) {
      const turn = (dizzy + (side < 0 ? 0 : 0.5)) * Math.PI * 2;
      if (eyes)
        glow
          .rect(ex + Math.cos(turn) * 1.5 * size - 1, y + Math.sin(turn) * 1.5 * size - 1, 2, 2, eyes)
          .dot(ex, y, eyes);
      continue;
    }
    if (eyes) {
      glow.rect(ex - 1.4 * size, y - 0.6 * size, 2.8 * size, Math.max(1, 2.2 * size * open), eyes);
      glow.dot(ex + 0.3, y, INK);
    }
    body.tube(
      [
        [x + side * 0.8 * size, y - 1.2 * size],
        [ex + side * 3 * size, y - 3.4 * size],
      ],
      [size],
      [ROSE[0]],
    );
  }
  const my = y + 4.4 * size;
  body.poly(
    [
      [x - 5.4 * size, my - 1.2],
      [x, my + 0.6],
      [x + 5.4 * size, my - 1.2],
      [x + 3 * size, my + (1.6 + mouth * 3) * size],
      [x - 3 * size, my + (1.6 + mouth * 3) * size],
    ],
    MAW[0],
  );
  for (const dx of [-2.6, 0, 2.6]) body.rect(x + dx * size - 0.5, my, 1, 1 + mouth, PALE[4]);
}

/** Asleep, its eyes are two lines over the soil. */
export function lids(body: Sketch, x: number, y: number, shut: number): void {
  for (const side of [-1, 1]) lid(body, x + side * 3.2, y, shut);
}

/** The side of it that looks at the light shines by itself, one pixel wide: it is what is seen of it in the dark. */
export function rim(glow: Sketch, body: Sketch, from: number, to: number, color: Color): Sketch {
  const edge = new Map<number, number>();
  body.each((color, px, py) => {
    if (color !== INK && py >= from && py < to && px < (edge.get(py) ?? Infinity)) edge.set(py, px);
  });
  for (const [py, px] of edge) glow.dot(px, py, color);
  return glow;
}

/** Where it has been bitten, from its middle: a hole of round teeth each time. Its face is the last to go. */
const BITES = [
  [12, -3, 5.4],
  [-12, 4, 5.6],
  [9, 8, 5.2],
  [-8, -8, 5.6],
] as const;

interface Lantern {
  x: number;
  /** Its foot. */
  y: number;
  /** How many bites it has, up to 4. */
  eaten: number;
  /** Pixels to one side: whoever bites it shakes it. */
  lean?: number;
  /** In its turn, from 0 to 1, for its leaves and its flame. */
  late: number;
  long: number;
  /** About to burst, from 0 to 1: rounder, and its thorns push from inside. */
  swollen?: number;
}
/**
 * Carved with a light inside, and scared to death: two round eyes that look everywhere, its brows up and a mouth that
 * shakes, with two teeth of root. The more it has been bitten, the lower its flame and the fewer its leaves.
 */
export function lantern(body: Sketch, glow: Sketch, how: Lantern): void {
  const { x: foot, y: floor, eaten, lean = 0, late, long, swollen = 0 } = how;
  const x = Math.round(foot + lean),
    y = floor - 12 - Math.round(swollen * 3),
    r = 12 + swollen * 4,
    shakes = Math.round(wave(late));
  crown(body, x, y - 8, 0.72 - eaten * 0.06, { lean: lean * 2, late, droop: eaten * 0.2, left: 5 - eaten });
  for (let i = 0; swollen > 0 && i < 9; i++) {
    const a = (i / 8) * Math.PI,
      far = r + swollen * (i % 2 ? 5 : 7);
    const [dx, dy] = [Math.cos(a), -Math.sin(a) * 0.9];
    body.tube(
      [
        [x + dx * (r - 3), y + dy * (r - 3)],
        [x + dx * far, y + dy * far],
      ],
      [2.2, 0.5],
      PALE.slice(1),
      { edge: INK },
    );
  }
  root(body, { x, y, r, long, stretch: 1.02 }, (one) => {
    for (const side of [-1, 1])
      one.tube(
        [
          [x + side * 2, y - 6.4],
          [x + side * 7.4, y - 4],
        ],
        [0.8],
        [ROSE[0]],
      );
    // What has been cut out, with its dark edge.
    for (const side of [-1, 1]) one.ball(x + side * 4.6, y, 3.5, 3.5, [MAW[0]]);
    one.ball(x + shakes, y + 7, 4.4, 2.6, [MAW[0]]);
    one.rect(x - 2 + shakes, y + 4, 1, 3, PALE[4]).rect(x + 1 + shakes, y + 4, 1, 2, PALE[4]);
    for (const [dx, dy, r] of BITES.slice(0, eaten))
      one.repaint((color, px, py) =>
        Math.hypot(px + 0.5 - x - dx, py + 0.5 - y - dy) < r + Math.sin(px * 2.1 + py) * 0.6 ? null : color,
      );
  });
  const flickers = Math.round(late * 4) % 2,
    flame = FIRE[Math.max(1, (eaten > 2 ? 2 : 3) - flickers)],
    // Each eye looks where the last bite came from.
    looks = eaten === 0 ? shakes : eaten % 2 ? 1 : -1;
  for (const side of [-1, 1]) {
    const wide = 2.5 - eaten * 0.15 + swollen;
    glow.ball(x + side * 4.6, y, wide, wide, [flame]);
    glow.rect(x + side * 4.6 - 0.5 + looks, y - 0.5, 1, 1, INK);
  }
  glow.rect(x - 2 + shakes, y + 8, 4, 1, flame);
}

/** The furrow that it leaves behind while it swims, towards the left, and the soil that it lifts over it. */
export function furrow(on: Sketch, x: number, y: number, long: number): Sketch {
  for (let i = long; i > 0; i--)
    on.ball(x - i * 6, y - 1 + (i % 2), 5.5 - i * 0.6, 2.8 - i * 0.3, SOIL.slice(0, 4), { edge: INK });
  return on;
}
