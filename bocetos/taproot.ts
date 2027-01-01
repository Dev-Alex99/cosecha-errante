import { INK, RAMPS, type Color } from './palette.ts';
import { wave } from './parts.ts';
import { Sketch } from './sketch.ts';

// A turnip, on its plant, on the ground or walking.

const { linen: PALE, leaf: LEAF, maw: MAW } = RAMPS;
/** Coral: the pinks of a real one turn at night into the violet of the parasites. */
export const ROSE = [RAMPS.chili[1], RAMPS.heart[2], RAMPS.heart[3], RAMPS.heart[4], RAMPS.linen[4]] as const;

interface Root {
  x: number;
  y: number;
  r: number;
  /** From its middle to its tip. */
  long: number;
  stretch?: number;
  /** Pixels that its tip is to one side. */
  bend?: number;
}

/** White under the ground, and rosy where the sun has touched it. */
export function root(on: Sketch, { x, y, r, long, stretch = 1, bend = 0 }: Root): Sketch {
  const one = new Sketch(on.width, on.height);
  one.tube(
    [
      [x, y + r * 0.3],
      [x + bend * 0.3, y + r * 0.7 + long * 0.35],
      [x + bend, y + r * 0.6 + long],
    ],
    [r * 0.75, r * 0.34, 0.6],
    PALE,
  );
  one.ball(x, y, r, r * 0.84 * stretch, PALE, { bias: 0.05 });
  one.repaint((color, px, py) => {
    const step = (PALE as readonly Color[]).indexOf(color),
      edge = y - r * 0.02 + Math.sin(px * 1.3) * 0.9 - Math.abs(px - x) * 0.12;
    return py < edge ? ROSE[Math.max(0, Math.min(4, step - 1))] : color;
  });
  return on.add(one, 0, 0, { edge: INK });
}

const FRONDS = [
  [-12, 6],
  [12, 7],
  [-9, 14],
  [9, 15],
  [0, 18],
] as const;
/** Broad leaves with a pale rib, all from one point. */
export function crown(on: Sketch, x: number, y: number, size: number, lean = 0, late?: number): Sketch {
  FRONDS.forEach(([side, tall], i) => {
    const drag = late === undefined ? 0 : wave(late + i * 0.15) * 1.6;
    const tip = [x + side * size + lean + drag, y - tall * size] as const;
    const bend = [x + side * size * 0.35 + lean * 0.4, y - tall * size * 0.9] as const;
    on.tube([[x, y + 1], bend, tip], [1 * size, 4.6 * size, 0.8], i < 2 ? LEAF.slice(0, 4) : LEAF.slice(0, 5), {
      edge: INK,
    });
    on.tube([[x, y], bend, [tip[0] * 0.8 + bend[0] * 0.2, tip[1] * 0.8 + bend[1] * 0.2]], [0.5, 0.5], [LEAF[4]]);
  });
  return on;
}

interface Grin {
  x: number;
  y: number;
  size: number;
  open: number;
  mouth: number;
  eyes: Color | null;
}
/** Sly: narrow eyes, close to each other, and a smile from side to side. */
export function grin(body: Sketch, glow: Sketch, { x, y, size, open, mouth, eyes }: Grin): void {
  for (const side of [-1, 1]) {
    const ex = x + side * 3.6 * size;
    body.ball(ex, y, 2.9 * size, 2.5 * size, [MAW[0]]);
    if (eyes) glow.rect(ex - 1.4 * size, y - 0.6 * size, 2.8 * size, Math.max(1, 2.2 * size * open), eyes);
    if (eyes) glow.dot(ex + 0.3, y, INK);
    body.tube(
      [
        [x + side * 0.8 * size, y - 1.2 * size],
        [ex + side * 3 * size, y - 3.4 * size],
      ],
      [1 * size],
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
