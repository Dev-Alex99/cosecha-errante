import { INK, RAMPS, SHADOW, SIGNS } from '../palette.ts';
import { PETALS, around, blossom, flashed, star, type Halves, type Pose } from '../parts.ts';
import type { Sketch } from '../sketch.ts';
import { ARMS, between, crown, lostHorn } from './bust.ts';
import type { Freed } from './freed.ts';
import { Pen, clamp, dice, type P } from './pen.ts';
import { joined, type Queenly, type Tailored } from './queen.ts';

// How the Queen of the nest ends each part of her fight. Her gown breaks with the light that was in it. In the forest she
// flees, and leaves a horn behind. Where the journey ends, that light comes out of her, she gets up, looks at the sun and
// becomes what there was to eat before the nights. Her crown stays.

const { spark, flash } = SIGNS;
const { locustWing: ROSE, straw: STRAW } = RAMPS;
type Frames = readonly (readonly [pose: Halves, ticks: number])[];

const screaming: Queenly = { up: 4, lean: -0.3, jaws: 1, ruff: 1, eyes: spark, lit: 1 };
const bent: Freed = { low: 30, shell: 42, lean: 0.75, nod: 0.45, arms: ARMS.guard, eyes: null, jaws: 0, lit: 0.9 };
const standing: Freed = { lean: -0.04, nod: -0.22, arms: ARMS.against, jaws: 0.1, lit: 0.7 };
/** On her knees, with a blade in the ground so as not to fall. */
const kneeling: Freed = {
  low: 36,
  lean: 0.85,
  nod: 0.5,
  nailed: [null, [44, 5]],
  arms: ARMS.guard,
  eyes: null,
  lit: 0.4,
};

/** All that light comes out at once. */
function bang({ stage, size, blank, freed, scraps }: Tailored, how: Freed): Pose {
  const { x, y } = stage.feet;
  const body = flashed(joined(freed(how)).body!);
  star(body, x, Math.round(y - 38 * size), Math.round(78 * size), flash, Math.round(26 * size));
  // It is the light itself: the night does not dim it.
  return { body: blank(), glow: scraps(body, [0, -30], 0.22, 92, 8).contour() };
}

/** Her gown breaks, and who wore it gets up. */
export function broken(tailored: Tailored): Halves[] {
  const { blank, queen, freed, scraps } = tailored;
  /** What flies goes by itself, over the same body in every frame. */
  const flying = (t: number): Halves => {
    const { glow, ...rest } = freed(bent);
    const pieces = scraps(scraps(blank(), [0, -30], t, 104, 8), [0, -22], t, 74, 6, 0.5).contour();
    return { ...rest, glow: glow.add(pieces) };
  };
  return [
    queen({ sway: -7, swing: 3, lean: -0.6, nod: -0.3, arms: ARMS.high, jaws: 1, eyes: null }),
    // It swells and the light opens it, each time in more places.
    ...[0.35, 0.35, 0.7, 0.7, 1, 1, 1].map((cracks, i) =>
      queen({
        ...screaming,
        full: 0.6 + cracks * 1.3,
        cracks,
        shift: i % 2 ? 1 : -1,
        up: 3 + cracks * 3,
        arms: between(ARMS.high, ARMS.cocked, i / 6),
      }),
    ),
    bang(tailored, { ...bent, low: 20 }),
    ...[0.45, 0.68, 0.88].map(flying),
    freed(bent),
    freed({ low: 18, shell: 46, lean: 0.35, nod: 0.2, arms: ARMS.guard, lit: 1 }),
    freed({ low: -2, shell: 50, lean: -0.4, nod: -0.2, up: 5, arms: ARMS.high, jaws: 1, ruff: 1, eyes: spark, lit: 1 }),
    freed({
      low: -4,
      shell: 50,
      lean: -0.46,
      nod: -0.2,
      up: 6,
      arms: ARMS.cocked,
      jaws: 1,
      ruff: 1,
      eyes: spark,
      lit: 1,
    }),
    freed({ low: 4, shell: 50, lean: 0.1, arms: ARMS.ready, jaws: 0.4 }),
  ];
}

/** She falls on her knees, her longest horn breaks, and she drags herself into the ground. The horn stays there. */
export function fled({ stage, size, blank, freed, hole, clods, lowered }: Tailored): Frames {
  const { x: X, y: Y } = stage.feet;
  /** Where it breaks off, and where it ends up. */
  const OFF = { x: 32, y: -78 },
    LIES = { x: 58, y: 2 };
  const horn = (on: Sketch, t: number): Sketch => {
    const pen = new Pen(stage),
      up = Math.sin(Math.min(1, t) * Math.PI) * 26;
    const at: P = [OFF.x + (LIES.x - OFF.x) * t, OFF.y + (LIES.y - OFF.y) * t * t - up];
    lostHorn(pen, at, 0.5 + t * 7.6);
    return on.add(pen.on);
  };
  const lying = (on: Sketch): Sketch => horn(on, 1);
  /** Drops of the light that was in her belly. */
  const bleeds = (on: Sketch, t: number, from = -18): Sketch => {
    for (const [i, [dx, up]] of (
      [
        [0, 30],
        [7, 22],
        [-8, 26],
        [3, 16],
      ] as const
    ).entries()) {
      const fall = (t + i * 0.27) % 1;
      on.rect(X + (from + dx) * size, Y - up * size * (1 - fall * fall), 2, 3, ROSE[2]);
    }
    return on;
  };
  const wounded = (how: Freed, t: number, broke = 1): Halves => {
    const pose = freed({ broken: true, ...how });
    return { ...pose, body: horn(pose.body, broke), glow: bleeds(pose.glow, t) };
  };
  /** Into the hole that she opens: it is where the horn is that anybody sees that she was there. */
  const goes = (depth: number, open: number, how: Freed): Halves => {
    const pose = lowered(freed({ broken: true, shift: -6, ...how }), depth, open);
    return { ...pose, body: lying(pose.body), glow: clods(pose.glow, depth / 150, 56, 3) };
  };
  /** What is left there: her horn, over the ground that closes. */
  const left = (open: number, t: number): Halves => ({
    ground: hole(open).ball(X + LIES.x * size, Y + (LIES.y + 2) * size, 10 * size, 3 * size, [SHADOW]),
    body: lying(blank()),
    glow: clods(blank(), t, 40, 2.6),
  });
  return [
    [{ body: flashed(joined(freed({ low: 4, lean: -0.5, arms: ARMS.high, jaws: 1 })).body!) }, 2],
    [wounded({ low: 8, sway: -8, lean: -0.75, nod: -0.4, arms: ARMS.limp, jaws: 1, eyes: null }, 0.1, 0.12), 3],
    [wounded({ low: 14, sway: -6, lean: -0.5, nod: -0.1, arms: ARMS.limp, jaws: 0.9, eyes: null }, 0.3, 0.38), 3],
    [wounded({ low: 26, sway: 2, lean: 0.4, nod: 0.3, arms: ARMS.guard, jaws: 0.6, eyes: null }, 0.5, 0.7), 3],
    [wounded({ ...kneeling, low: 40 }, 0.7), 5],
    // She gets her breath back, twice.
    [wounded({ ...kneeling, jaws: 0.5 }, 0.1), 5],
    [wounded({ ...kneeling, low: 39, lean: 0.92 }, 0.4), 6],
    [wounded({ ...kneeling, jaws: 0.5 }, 0.7), 5],
    // And looks at whoever has done it: this is not over.
    [wounded({ low: 24, lean: 0.2, nod: -0.15, arms: ARMS.guard, jaws: 0.2 }, 0.2), 7],
    [
      wounded({ low: 14, lean: -0.3, nod: -0.2, up: 5, arms: ARMS.high, jaws: 1, ruff: 1, eyes: spark, lit: 1 }, 0.5),
      5,
    ],
    [
      wounded(
        { low: 13, lean: -0.34, nod: -0.2, up: 6, arms: ARMS.cocked, jaws: 1, ruff: 1, eyes: spark, lit: 1 },
        0.8,
      ),
      9,
    ],
    [goes(6, 0.7, { low: 30, lean: 0.7, nod: 0.3, arms: ARMS.guard, jaws: 0.5 }), 3],
    [goes(34, 1, { low: 26, lean: 0.4, nod: 0.2, arms: ARMS.guard }), 3],
    [goes(66, 1, { low: 20, lean: 0.1, arms: ARMS.high }), 3],
    [goes(98, 0.9, { low: 14, lean: -0.1, arms: ARMS.high }), 3],
    [goes(126, 0.75, { low: 10, arms: ARMS.high }), 3],
    [left(0.6, 0.3), 4],
    [left(0.4, 0.55), 5],
    [left(0.22, 0.8), 6],
    [left(0, 1), 130],
  ];
}

interface Petal {
  x: number;
  y: number;
  /** When what she is there goes away. */
  from: number;
  kind: keyof typeof PETALS;
}

/** Around her crown, one after another, what was not left to grow. */
const GARDEN = [
  [-9, 3, 'white'],
  [13, 1, 'pink'],
  [2, 6, 'gold'],
  [-17, -1, 'pink'],
  [21, 5, 'white'],
  [-5, -5, 'gold'],
  [29, -2, 'gold'],
  [-26, 4, 'white'],
  [9, 11, 'pink'],
  [-13, 10, 'gold'],
  [36, 6, 'pink'],
  [-34, -1, 'gold'],
] as const;

/** The light comes out of her, one ray after another, until there is nothing else. Then she looks at the sun, and goes with the wind. */
export function ended(tailored: Tailored): Frames {
  const { stage, size, blank, freed } = tailored;
  const { x: X, y: Y } = stage.feet,
    { width, height, k } = stage;

  /** Of the light that comes out of her chest: thin, behind her, and more and longer each time. `part`: from 0 to 1. */
  function shining(how: Freed, part: number, turn: number): Halves {
    const pose = freed({ ...how, lit: 1 }),
      glow = blank();
    const [cx, cy] = [X, Y - 58 * size];
    around(17, turn).forEach((angle, i) => {
      // One here and one on the other side: they do not open in order.
      const which = (i * 7) % 17,
        open = clamp(part * 1.5 - which / 34);
      if (open <= 0) return;
      const far = (58 + dice(which, 3) * 34) * size * open,
        wide = (1.4 + dice(which, 5) * 3.2) * size * open;
      const at = (d: number): readonly [number, number] => [
        cx + Math.cos(angle * Math.PI * 2) * d,
        cy + Math.sin(angle * Math.PI * 2) * d,
      ];
      glow.tube([at(0), at(far * 0.55), at(far)], [0.6, wide, 0.2], [STRAW[2]]);
      glow.tube([at(0), at(far * 0.5), at(far * 0.9)], [0.6, wide * 0.55, 0.2], [flash]);
    });
    // She stands against it, and it eats her from the inside.
    const { pixels } = pose.body,
      reach = (6 + part * 44) * size;
    glow.repaint((color, x, y) => (pixels[y * width + x] || pose.legs.pixels[y * width + x] ? null : color));
    for (const layer of [pose.legs, pose.body])
      layer.pixels.forEach((color, at) => {
        if (!color) return;
        const [x, y] = [at % width, Math.floor(at / width)];
        const heat = 1 - Math.hypot(x - cx, y - cy) / reach + (dice(x >> 1, y >> 1, 17) - 0.5) * 0.5;
        if (heat > 0.12) glow.dot(x, y, heat > 0.5 ? flash : heat > 0.28 ? STRAW[4] : ROSE[2]);
      });
    return { ...pose, glow: pose.glow.add(glow) };
  }

  /** Where her crown is when it no longer has a head under it, and where it stays. */
  const HELD = { x: 14, y: -92 },
    LEFT = { x: 24, y: -4 };
  const FALL = 0.45;
  function fallen(on: Sketch, t: number): Sketch {
    const down = clamp(t / FALL);
    const pen = new Pen(stage);
    const at = [HELD.x + (LEFT.x - HELD.x) * down, HELD.y + (LEFT.y - HELD.y) * down * down] as const;
    pen.ball([at[0] + 1, at[1] - 1], 9, 4.5, RAMPS.tick, { edge: INK });
    crown(pen, at, -0.1 + down * 0.42, true);
    return on.add(pen.on);
  }
  /** Of the wind that takes them, in pixels by the end. */
  const WIND = { x: 92 * size, up: 44 * size };

  /** At a moment from 0 to 1: from her head down, she is petals. */
  function petals(t: number): Pose {
    const { ground, body } = joined(freed({ ...standing, lit: 0 }));
    const all = body!;
    const top = Y - 116 * size,
      tall = Y + 8 - top;
    const gone = (x: number, y: number): number => ((y - top) / tall) * 0.72 + (dice(x >> 1, y >> 1, 7) - 0.5) * 0.07;
    const leaving: Petal[] = [];
    all.pixels.forEach((color, i) => {
      const [x, y] = [i % width, Math.floor(i / width)];
      if (color && dice(x, y, 11) < 0.026)
        leaving.push({ x, y, from: gone(x, y), kind: (['white', 'pink', 'white', 'gold'] as const)[(x + y) % 4] });
    });
    all.repaint((color, x, y) => {
      const left = gone(x, y) - t;
      if (left < 0) return null;
      if (left < 0.035) return flash;
      return left < 0.08 ? STRAW[4] : color;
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
      if (age > 0.42) glow.rect(px, py, 2, 1, light);
      else if (turn > 0.8) blossom(glow, Math.round(px), Math.round(py), 1, PETALS[kind]);
      else glow.rect(px, py, 2 + ((x >> 1) % 3), 2, light).rect(px, py + 1, 2, 1, shade);
    }
    return { ground: t < 0.6 ? ground : undefined, body: fallen(all, t), glow };
  }

  function garden(open: number): Pose {
    const at = [X + LEFT.x * k, Y + LEFT.y * k] as const;
    const flowers = blank();
    GARDEN.forEach(([dx, dy, kind], i) => {
      const mine = clamp(open * 2.2 - i * 0.1, 0, 1);
      if (mine > 0) blossom(flowers, Math.round(at[0] + dx), Math.round(at[1] + dy + 2), mine, PETALS[kind]);
    });
    return {
      ground: blank().ball(at[0], at[1] + 3, 13 * size, 4 * size, [SHADOW]),
      body: fallen(blank(), 1),
      glow: flowers,
    };
  }

  const RISES = 9;
  return [
    [{ body: flashed(joined(freed({ low: 4, lean: -0.5, arms: ARMS.high, jaws: 1 })).body!) }, 2],
    [freed({ low: 10, sway: -8, lean: -0.75, nod: -0.4, arms: ARMS.limp, jaws: 1, eyes: null }), 4],
    [freed({ ...kneeling, low: 38, lit: 1 }), 4],
    // She gets up against it, and each time there is more.
    [shining({ low: 24, lean: 0.2, nod: -0.1, arms: ARMS.guard, jaws: 0.6, eyes: null }, 0.2, 0.61), 4],
    [shining({ low: 10, lean: -0.2, nod: -0.2, up: 3, arms: ARMS.high, jaws: 0.9, eyes: null }, 0.34, 0.615), 4],
    ...[0.48, 0.6, 0.72, 0.86, 1].map(
      (part, i) =>
        [
          shining(
            {
              low: 2 - i,
              lean: -0.36 - i * 0.03,
              nod: -0.25,
              up: 5 + i * 0.5,
              arms: between(ARMS.high, ARMS.cocked, i / 4),
              jaws: 1,
              ruff: 1,
              eyes: spark,
              shift: i % 2 ? 1 : -1,
            },
            part,
            0.62 + i * 0.008,
          ),
          i < 2 ? 4 : 3,
        ] as const,
    ),
    [bang(tailored, { low: 0, lean: -0.4, arms: ARMS.cocked, jaws: 1 }), 4],
    [freed({ ...bent, shell: 0 }), 9],
    [freed({ ...standing, low: 14, lean: 0.25, nod: 0.05, arms: between(ARMS.guard, ARMS.against, 0.4) }), 6],
    [freed(standing), 14],
    ...Array.from({ length: RISES }, (_, i) => [petals((i + 0.6) / RISES), 5] as const),
    ...[0.2, 0.4, 0.6, 0.8].map((open) => [garden(open), 4] as const),
    // For as long as anybody looks at it.
    [garden(1), 150],
  ];
}
