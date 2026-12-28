import { INK, RAMPS, type Color, type Ramp } from './palette.ts';
import type { Sketch } from './sketch.ts';

// A pumpkin, on its plant, on the ground, in the air or walking.

const { pumpkin: SKIN, leaf: LEAF, stem: STEM } = RAMPS;

interface Gourd {
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** In turns, how far it has rolled: its ribs go around it. */
  rolled?: number;
  /** Pixels that its stem is to one side. Without a number, it has none. */
  stem?: number | null;
  ramp?: Ramp;
}

/** Its ribs go from the sides to the middle, each one over the last. */
const RIBS = [
  [-1, 0.42],
  [1, 0.42],
  [-0.55, 0.5],
  [0.55, 0.5],
  [0, 0.46],
] as const;

export function gourd(on: Sketch, { x, y, rx, ry, rolled = 0, stem = 0, ramp = SKIN }: Gourd): Sketch {
  on.ball(x, y, rx, ry, [ramp[1]], { edge: INK });
  const angle = rolled * Math.PI * 2;
  for (const [off, wide] of RIBS) {
    const [dx, dy] = [off * rx * 0.6 * Math.cos(angle), off * rx * 0.6 * Math.sin(angle)];
    on.ball(x + dx, y + dy + Math.abs(off) * 0.5, rx * wide, ry * (1 - 0.08 * Math.abs(off)), ramp, {
      edge: ramp[0],
      bias: -0.14 * off - 0.04,
      turn: rolled,
    });
  }
  if (stem !== null) {
    const [ux, uy] = [Math.sin(angle), -Math.cos(angle)];
    const top = { x: x + ux * (ry - 1), y: y + uy * (ry - 1) };
    const thick = Math.max(1, rx * 0.14);
    on.tube(
      [
        [top.x, top.y],
        [top.x + ux * rx * 0.25, top.y + uy * rx * 0.25],
        [top.x + ux * rx * 0.36 + rx * 0.22 + stem, top.y + uy * rx * 0.36],
      ],
      [thick * 1.3, thick * 0.8],
      STEM,
      { edge: INK },
    );
  }
  return on;
}

/** A big leaf with lobes, wider than it is tall. */
export function lobed(on: Sketch, x: number, y: number, size: number, turn: number, ramp: Ramp = LEAF): Sketch {
  const angle = turn * Math.PI * 2;
  for (const side of [-1, 1])
    on.ball(
      x + Math.cos(angle) * side * size * 0.6,
      y + Math.sin(angle) * side * size * 0.6 + size * 0.12,
      size * 0.6,
      size * 0.45,
      ramp,
      {
        edge: INK,
        turn,
      },
    );
  on.ball(x, y - size * 0.1, size * 0.75, size * 0.6, ramp, { edge: LEAF[0], turn });
  return on.rect(x, y - size * 0.3, 1, size * 0.7, LEAF[1]);
}

interface Lit {
  x: number;
  y: number;
  /** 1 for a face as wide as that of the awakened one. */
  size: number;
  /** From 0 to 1. */
  mouth: number;
  eyes: Color | null;
  fire: Color;
}

/** Its face is a hole with light inside: what is lit goes in another layer. */
export function carve(body: Sketch, glow: Sketch, { x, y, size, mouth, eyes, fire }: Lit): void {
  const dark = RAMPS.maw[0];
  const at = (dx: number, dy: number): [number, number] => [x + dx * size, y + dy * size];
  for (const side of [-1, 1]) {
    body.poly([at(side * 1.6, -0.4), at(side * 10, -6.4), at(side * 10, 0.8), at(side * 4, 2.4)], dark);
    if (eyes) glow.poly([at(side * 3.6, -0.2), at(side * 9, -4), at(side * 9, 0), at(side * 4.8, 1.4)], eyes);
    else body.poly([at(side * 3.6, 0), at(side * 9, -2), at(side * 9, -0.6), at(side * 4.8, 1.2)], INK);
  }
  const top = 3.6,
    low = top + 3 + mouth * 5;
  body.poly(
    [at(-10.5, top - 1), at(-8, top), at(8, top), at(10.5, top - 1), at(7.5, low), at(0, low + 1.4), at(-7.5, low)],
    dark,
  );
  if (size < 0.6) {
    if (eyes) glow.poly([at(-7, top + 1.6), at(7, top + 1.6), at(4, low - 0.4), at(-4, low - 0.4)], fire);
    return;
  }
  if (eyes) glow.poly([at(-8, top + 1.4), at(8, top + 1.4), at(6, low - 1), at(0, low), at(-6, low - 1)], fire);
  // Its teeth are what was not carved.
  for (const dx of [-6, -2, 2, 6]) {
    const tooth = [at(dx - 1.7, top - 0.4), at(dx + 1.7, top - 0.4), at(dx, top + 2 + mouth)] as const;
    body.poly(tooth, SKIN[1]);
    glow.repaint((color, px, py) => (inside(tooth, px + 0.5, py + 0.5) ? null : color));
  }
  for (const dx of [-4, 0, 4]) {
    const tooth = [at(dx - 1.6, low + 0.8), at(dx, low - 1.8 - mouth), at(dx + 1.6, low + 0.8)] as const;
    body.poly(tooth, SKIN[1]);
    glow.repaint((color, px, py) => (inside(tooth, px + 0.5, py + 0.5) ? null : color));
  }
}

type Corner = readonly [number, number];
function inside([a, b, c]: readonly [Corner, Corner, Corner], x: number, y: number): boolean {
  const side = (p: Corner, q: Corner): boolean => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]) < 0;
  return side(a, b) === side(b, c) && side(b, c) === side(c, a);
}
