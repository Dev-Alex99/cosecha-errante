import { INK, RAMPS, SHADOW, SIGNS } from '../palette.ts';
import { PETALS, blossom, flashed, star, type Pose } from '../parts.ts';
import type { Sketch } from '../sketch.ts';
import { ARMS, between, crown } from './bust.ts';
import { freed, type Freed } from './freed.ts';
import { Pen, clamp, dice } from './pen.ts';
import { HIT, LOW, STAGE, blank, joined, queen, scraps, type Queenly } from './queen.ts';

// How the Queen of the nest ends: her gown breaks with the light that was in it, who wore it gets up, looks at the sun
// and becomes what there was to eat before the nights. Her crown stays.

const { spark, flash } = SIGNS;
const { feet, width, height } = STAGE;
const { x: X, y: Y } = feet;

const screaming: Queenly = { up: 4, lean: -0.34, nod: -0.2, jaws: 1, ruff: 1, eyes: spark, lit: 1 };
/** It swells and the light opens it, each time in more places. */
const breaking = [0.35, 0.65, 1].map((cracks, i) =>
  queen({ ...screaming, full: 1 + i * 0.5, cracks, shift: i % 2, arms: between(ARMS.high, ARMS.cocked, i / 2) }),
);

const bent: Freed = { low: 30, shell: 42, lean: 0.75, nod: 0.45, arms: ARMS.guard, eyes: null, jaws: 0, lit: 0.9 };
const standing: Freed = { shell: 50, lean: -0.04, nod: -0.22, arms: ARMS.against, jaws: 0.1, lit: 0.7 };

/** All that light comes out at once. */
function bang(): Pose {
  const body = flashed(joined(freed({ ...bent, low: 20 })).body!);
  star(body, X, Y - 38, 78, flash, 26);
  return { body: scraps(body, [0, -30], 0.22, 92, 8) };
}
/** What flies goes by itself, over the same body in every frame. */
const flying = (t: number): Pose => {
  const { glow, ...rest } = freed(bent);
  const pieces = scraps(scraps(blank(), [0, -30], t, 104, 8), [0, -22], t, 74, 6, 0.5).contour();
  return { ...rest, glow: glow.add(pieces) };
};

/** Where her crown is when it no longer has a head under it, and where it stays. */
const HELD = { x: 14, y: -92 },
  LEFT = { x: 24, y: -4 };
const FALL = 0.45;
function fallen(on: Sketch, t: number): Sketch {
  const down = clamp(t / FALL);
  const pen = new Pen(STAGE);
  const at = [HELD.x + (LEFT.x - HELD.x) * down, HELD.y + (LEFT.y - HELD.y) * down * down] as const;
  pen.ball([at[0] + 1, at[1] - 1], 9, 4.5, RAMPS.tick, { edge: INK });
  crown(pen, at, -0.1 + down * 0.42);
  return on.add(pen.on);
}

interface Petal {
  x: number;
  y: number;
  /** When what she is there goes away. */
  from: number;
  kind: keyof typeof PETALS;
}
/** Of the wind that takes them, in pixels by the end. */
const WIND = { x: 92, up: 44 };

/** At a moment from 0 to 1: from her head down, she is petals. */
function petals(t: number): Pose {
  const { ground, body } = joined(freed({ ...standing, shell: 50, lit: 0 }));
  const all = body!;
  const top = 34,
    tall = Y + 8 - top;
  const gone = (x: number, y: number): number => ((y - top) / tall) * 0.72 + (dice(x >> 1, y >> 1, 7) - 0.5) * 0.12;
  const leaving: Petal[] = [];
  all.pixels.forEach((color, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    if (color && dice(x, y, 11) < 0.021)
      leaving.push({ x, y, from: gone(x, y), kind: (['white', 'pink', 'white', 'gold'] as const)[(x + y) % 4] });
  });
  all.repaint((color, x, y) => {
    const left = gone(x, y) - t;
    if (left < 0) return null;
    if (left < 0.035) return flash;
    return left < 0.08 ? RAMPS.straw[4] : color;
  });
  const glow = blank();
  for (const { x, y, from, kind } of leaving) {
    const age = t - from;
    if (age <= 0 || age > 0.5) continue;
    const turn = dice(x, y, 13);
    const px = x + age * WIND.x * (0.6 + turn * 0.9),
      py = y - age * WIND.up * (0.4 + turn) + Math.sin(age * 16 + turn * 6) * 3;
    if (px > width - 3 || py < 2 || py > height - 3) continue;
    const [shade, light] = PETALS[kind];
    if (age > 0.4) glow.dot(px, py, light);
    else glow.rect(px, py, 2 + ((x >> 1) % 2), 2, light).dot(px, py + 1, shade);
  }
  return { ground: t < 0.6 ? ground : undefined, body: fallen(all, t), glow };
}

/** Around her crown, one after another, what was not left to grow. */
const GARDEN = [
  [-9, 3, 'white'],
  [13, 1, 'pink'],
  [2, 6, 'gold'],
  [-17, -1, 'pink'],
  [21, 5, 'white'],
  [-5, -5, 'gold'],
] as const;
function garden(open: number): Pose {
  const body = fallen(blank(), 1);
  const at = [X + LEFT.x * STAGE.k, Y + LEFT.y * STAGE.k] as const;
  const flowers = blank();
  GARDEN.forEach(([dx, dy, kind], i) => {
    const mine = clamp(open * 1.9 - i * 0.16, 0, 1);
    if (mine > 0) blossom(flowers, Math.round(at[0] + dx), Math.round(at[1] + dy + 2), mine, PETALS[kind]);
  });
  return { ground: blank().ball(at[0], at[1] + 3, 13, 4, [SHADOW]), body, glow: flowers };
}

const RISES = 7;
export const ENDING: readonly (readonly [pose: Pose, ticks: number])[] = [
  [{ body: flashed(joined(queen({ sway: -4, lean: -0.4, arms: ARMS.high, jaws: 1 })).body!) }, 2],
  [queen({ ...HIT, lean: -0.6, nod: -0.3, arms: ARMS.limp, jaws: 1, eyes: null }), 5],
  [queen({ ...LOW, lean: 0.55, nod: 0.3, arms: ARMS.guard, jaws: 0.3, eyes: null }), 7],
  ...[0, 1, 2, 1, 2, 1, 2].map((i, n) => [breaking[i], n < 2 ? 5 : 2] as const),
  [bang(), 3],
  [flying(0.45), 3],
  [flying(0.68), 4],
  [flying(0.88), 5],
  [freed(bent), 10],
  [freed({ ...bent, low: 20, lean: 0.45, nod: 0.2, shell: 47, eyes: undefined }), 5],
  [freed({ ...standing, low: 8, lean: 0.12, nod: 0, arms: between(ARMS.guard, ARMS.against, 0.5) }), 5],
  [freed(standing), 14],
  ...Array.from({ length: RISES }, (_, i) => [petals((i + 0.6) / RISES), 5] as const),
  ...[0.25, 0.5, 0.75].map((open) => [garden(open), 5] as const),
  // For as long as anybody looks at it.
  [garden(1), 150],
];

/** Her gown breaks and she is still alive: what issue #161 needs for her last phase. */
export const SHED = [...breaking, bang(), flying(0.45), flying(0.68), flying(0.88)];
