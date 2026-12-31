import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { Sketch, mix } from './sketch.ts';

// An onion, on its plant, on the ground, in the air or walking.

const { linen: PAPER, straw: COPPER, stream: WATER, leaf: LEAF, root: ROOT, maw: MAW } = RAMPS;

interface Bulb {
  /** The middle of its round part. */
  x: number;
  y: number;
  /** Radius of that part, and how far over it its neck ends. */
  r: number;
  neck: number;
  /** Pixels that its neck is to one side. */
  lean?: number;
  /** How much wider than tall it gets, being 1 as it is. */
  squash?: number;
  ramp?: Ramp;
  /** The dry skin of its neck, from its shade on. */
  skin?: Ramp;
}

/** Its layers show as lines that go from the neck to the roots, and its neck is still dressed in the dry one. */
export function bulb(on: Sketch, { x, y, r, neck, lean = 0, squash = 1, ramp = PAPER, skin = COPPER }: Bulb): Sketch {
  const one = new Sketch(on.width, on.height);
  one.tube(
    [
      [x, y],
      [x, y - r * 0.55],
      [x + lean, y - neck],
    ],
    [r, r * 0.9, r * 0.5, 1.8, 1.5],
    ramp,
    { bias: 0.08 },
  );
  const half = new Map<number, [number, number]>();
  one.each((_, px, py) => {
    const [from, to] = half.get(py) ?? [px, px];
    half.set(py, [Math.min(from, px), Math.max(to, px)]);
  });
  const steps = ramp as readonly Color[];
  one.repaint((color, px, py) => {
    const [from, to] = half.get(py)!,
      wide = (to - from) / 2 || 1,
      u = (px - (from + to) / 2) / wide;
    const up = (y - py) / neck,
      step = steps.indexOf(color);
    // The dry skin of its neck.
    if (up > 0.52 + 0.06 * Math.cos(u * 9)) return skin[Math.max(0, Math.min(3, step - 1))];
    const line = [-0.62, -0.12, 0.42, 0.84].some((at) => Math.abs(u - at) * wide < 0.5);
    return line && wide > 3 ? (step > 2 ? COPPER[3] : steps[Math.max(0, step - 1)]) : color;
  });
  const wider = new Sketch(on.width, on.height);
  if (squash === 1) return on.add(one, 0, 0, { edge: INK });
  // It gets wider from its foot.
  const foot = y + r;
  for (let py = 0; py < on.height; py++)
    for (let px = 0; px < on.width; px++) {
      const color = one.colorAt(
        Math.floor(foot - (foot - py - 0.5) * squash) * on.width + Math.floor(x + (px + 0.5 - x) / squash),
      );
      if (color) wider.dot(px, py, color);
    }
  return on.add(wider, 0, 0, { edge: INK });
}

/** The hollow leaves that come out of its neck: how far each one goes to its side, and how tall it is. */
const PLUME = [
  [-9, 11],
  [9, 12],
  [-5, 16],
  [6, 17],
  [0, 20],
] as const;

export function plume(on: Sketch, x: number, y: number, size: number, drag = 0, droop = 0): Sketch {
  PLUME.forEach(([side, tall], i) => {
    const high = tall * size,
      out = side * size + drag * (tall / 14);
    on.tube(
      [
        [x + side * 0.12, y + 1],
        [x + out * 0.35, y - high * 0.75],
        [x + out * 0.8, y - high * (1.15 - droop * 0.5)],
        [x + out * (1.25 + droop * 0.3), y - high * (0.72 - droop * 0.75)],
      ],
      [1.9 * size, 1.8 * size, 0.6],
      i < 2 ? LEAF.slice(0, 4) : LEAF.slice(1),
      { edge: INK },
    );
  });
  return on;
}

/** A tear, with its round end down. */
export function tear(on: Sketch, x: number, y: number, size: number): Sketch {
  if (size < 1) return on.rect(x, y - 1, 1, 2, WATER[3]);
  return on
    .tube(
      [
        [x, y - size * 2.4],
        [x, y],
      ],
      [0.3, size],
      WATER.slice(1),
      { edge: WATER[0] },
    )
    .dot(x - size * 0.4, y - size * 0.4, SIGNS.spark);
}

/** The roots it stands on, like a beard. */
export function beard(on: Sketch, x: number, y: number, wide: number, long: number, sway = 0): Sketch {
  for (let i = -3; i <= 3; i++)
    on.tube(
      [
        [x + i * wide * 0.2, y],
        [x + i * wide * 0.27, y + long * 0.6],
        [x + i * wide * 0.3 + sway, y + long * (1 - Math.abs(i) * 0.09)],
      ],
      [1.1, 0.7],
      ROOT.slice(1),
      { edge: INK },
    );
  return on;
}

interface Sorrow {
  x: number;
  y: number;
  size: number;
  /** From 0, shut, to 1. */
  open: number;
  mouth: number;
  eyes: Color | null;
}

/** Two big eyes full of water, whose brows fall to the sides, and a mouth that trembles. */
export function sorrow(body: Sketch, glow: Sketch, { x, y, size, open, mouth, eyes }: Sorrow): void {
  for (const side of [-1, 1]) {
    const ex = x + side * 4.1 * size;
    body.ball(ex, y, 3.2 * size, 3.4 * size, [MAW[0]]);
    if (eyes && open > 0) {
      glow.ball(ex, y + 0.6 * size, 2.3 * size, mix(0.8, 2.5, open) * size, [eyes]);
      glow.rect(ex - 0.5 + size * 0.3, y, 1, Math.max(1, Math.round(2 * open * size)), INK);
    } else body.rect(ex - 2 * size, y + size, 4 * size, 1, COPPER[1]);
    // Its lid, higher on the inside.
    body.tube(
      [
        [x + side * 1.4 * size, y - 4.4 * size],
        [ex + side * 3.6 * size, y - 1.6 * size],
      ],
      [1.1 * size, 0.9 * size],
      [COPPER[1]],
    );
  }
  const my = y + 5.6 * size;
  body.ball(x, my + mouth * size, (1.8 + mouth * 1.4) * size, (0.9 + mouth * 2.2) * size, [MAW[0]]);
  if (mouth > 0.5) body.ball(x, my + mouth * 2 * size, 1.6 * size, size, [MAW[1]]);
}
