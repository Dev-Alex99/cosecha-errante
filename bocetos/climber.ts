import { INK, RAMPS, SIGNS, type Color } from './palette.ts';
import { blossom, PETALS } from './parts.ts';
import { Sketch, along } from './sketch.ts';

// A climbing bean: its stalks, which twist around each other, its leaves in threes and its pods.

const { leaf: LEAF, straw: STRAW, maw: MAW, chili: BEAN } = RAMPS;
export const POD = [RAMPS.silk[0], RAMPS.linen[2], RAMPS.linen[3]] as const;
type Point = readonly [number, number];

/** Two stalks that cross each other along the same way: where one goes over the other there is a line. */
/** Its skin when it is awake: that of a speckled bean. */
export const SPECKLED = [RAMPS.silk[0], RAMPS.linen[2], RAMPS.linen[3], RAMPS.linen[4]] as const;

export function twine(on: Sketch, way: readonly Point[], thick: number, turns: number, from = 0, ramp: readonly Color[] = LEAF.slice(0, 4)): Sketch {
  const one = new Sketch(on.width, on.height).tube(way, [thick * 1.3, thick * 1.2, thick], ramp, { bias: 0.1 });
  for (let i = 0; i <= turns * 2; i++) {
    const t = (i + (from % 1)) / (turns * 2 + 1);
    if (t > 0.98) continue;
    const [x, y] = along(way, t),
      [nx, ny] = along(way, t + 0.02),
      d = Math.hypot(nx - x, ny - y) || 1,
      [ux, uy] = [(nx - x) / d, (ny - y) / d];
    const w = thick * 1.3;
    for (let k = -w; k <= w; k += 0.5) {
      const at = Math.floor(y + ux * k + uy * k * 0.8) * on.width + Math.floor(x - uy * k + ux * k * 0.8);
      if (one.colorAt(at)) one.set(at, ramp === SPECKLED && i % 2 ? BEAN[2] : ramp[0]);
      const light = at - on.width;
      if (one.colorAt(light) && one.colorAt(light) !== ramp[0] && one.colorAt(light) !== BEAN[2]) one.set(light, ramp[3]);
    }
  }
  return on.add(one, 0, 0, { edge: INK });
}

/** Three leaves together, as a heart each. */
export function trio(on: Sketch, x: number, y: number, size: number, turn = 0): Sketch {
  for (const at of [0.42, 0.08, 0.75]) {
    const a = (at + turn) * Math.PI * 2;
    on.ball(x + Math.cos(a) * size, y + Math.sin(a) * size * 0.8, size * 0.95, size * 0.62, LEAF.slice(1), {
      edge: INK,
      turn: at + turn,
    });
  }
  return on;
}

/** Hanging, with its beans swelling it. `open`: they are seen. */
export function pod(on: Sketch, x: number, y: number, dx: number, dy: number, size = 1, open = false): Sketch {
  const way: Point[] = [
    [x, y],
    [x + dx * 0.1, y + dy * 0.6],
    [x + dx, y + dy],
  ];
  on.tube(way, [1.1 * size, 2.3 * size, 2.1 * size, 0.4], [...POD, RAMPS.linen[4]], { edge: INK });
  for (const t of [0.3, 0.52, 0.72]) {
    const [bx, by] = along(way, t);
    if (open) on.ball(bx, by, 1.3 * size, 1.3 * size, BEAN.slice(1, 4));
    else on.rect(bx - 0.6, by - 0.6, 2, 1, BEAN[2]);
  }
  return on;
}

export const flower = (on: Sketch, x: number, y: number): Sketch => blossom(on, x, y, 1, PETALS.white);

/** The head of a snake that is a pod: its two halves are its jaws, and its beans, its teeth. */
export function jaws(
  body: Sketch,
  glow: Sketch,
  { x, y, size, open, eyes }: { x: number; y: number; size: number; open: number; eyes: Color | null },
): void {
  const ramp = [...POD, RAMPS.linen[4]];
  const half = (up: number): void => {
    const tip: Point = [x + 14 * size, y + up * (1 + open * 6) * size + 1];
    body.tube(
      [
        [x - 4 * size, y],
        [x + 5 * size, y + up * (2 + open * 4.5) * size],
        tip,
      ],
      [4 * size, 4.2 * size, 1],
      ramp,
      { edge: INK },
    );
  };
  half(1);
  if (open > 0.2) {
    body.poly(
      [
        [x, y],
        [x + 11 * size, y - open * 4 * size],
        [x + 11 * size, y + open * 5 * size],
      ],
      MAW[0],
    );
    for (const dx of [4, 7, 10]) body.ball(x + dx * size, y + (1 + open * 3) * size, 1.4 * size, 1.4 * size, BEAN.slice(1, 4));
  }
  half(-1);
  if (eyes) {
    body.ball(x + 2.5 * size, y - (3 + open * 2) * size, 2.4 * size, 2.2 * size, [MAW[0]]);
    glow.rect(x + 1.6 * size, y - (4 + open * 2) * size, 2.4 * size, 2 * size, eyes);
    glow.dot(x + 3 * size, y - (3.4 + open * 2) * size, eyes === SIGNS.spark ? MAW[0] : INK);
  }
}
