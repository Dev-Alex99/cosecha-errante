import type { EntityDrawing } from '../drawing.ts';
import { noise } from '../pixels.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import { film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The pass between the mountains where the journey ends: its rocks, the two that stand like a gate ahead of the beast, and
// whoever watches from them the last night and comes over the edge.

const SIZE = { width: 168, height: 176 };
const [X, Y] = [84, 132];
const { shell: ROCK, meadow: MOSS, soil: DUST, straw: SUN, tick: CLAW } = RAMPS;
/** Under them: what goes with any land they stand on, green, black or white. */
const EARTH = ROCK[0];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Spire {
  dx: number;
  dy: number;
  wide: number;
  tall: number;
  /** Where its top leans to. */
  lean?: number;
}

/** A blade of rock: one side in the light, the other in the shade, and a ledge or two across. */
function spire(on: Sketch, { dx, dy, wide, tall, lean = 0 }: Spire): Sketch {
  const [x, y, top] = [X + dx, Y + dy, Y + dy - tall];
  const half = wide / 2,
    ridge = x + lean + half * 0.12;
  const left = [x - half, x - half * 0.86, x - half * 0.5 + lean * 0.7, x - half * 0.2 + lean];
  const right = [x + half, x + half * 0.92, x + half * 0.62 + lean * 0.7, x + half * 0.3 + lean];
  const rows = [y, y - tall * 0.35, y - tall * 0.74, top];
  const outline = [
    ...left.map((px, i) => [px, rows[i]] as const),
    ...right.map((px, i) => [px, rows[i]] as const).reverse(),
  ];
  const rock = blank().poly(outline, ROCK[1]);
  const middle = [x - half * 0.05, x + half * 0.16, ridge, ridge];
  // The side that the light does not reach.
  rock.poly(
    [...middle.map((px, i) => [px, rows[i]] as const), ...right.map((px, i) => [px, rows[i]] as const).reverse()],
    ROCK[0],
  );
  // The top, flat and with the light on it.
  rock.poly(
    [
      [left[3], top],
      [ridge, top - 3],
      [right[3], top + 1],
      [ridge + 1, top + 5],
    ],
    ROCK[3],
  );
  on.add(
    rock.repaint((color, px, py) => {
      const grain = noise(px + dx * 7, (py + 900) * 0.45, 7) * 0.6 + noise(px + 60, py + dx * 3 + 300, 3) * 0.4;
      const step = ROCK.findIndex((one) => one === color);
      // Moss on what is flat, which is what is low and to the light.
      if (step === 1 && grain > 0.62 && py > y - tall * 0.3) return MOSS[1];
      if (grain > 0.63) return ROCK[Math.min(3, step + 1)];
      return grain < 0.33 ? ROCK[Math.max(0, step - 1)] : color;
    }),
    0,
    0,
    { edge: INK },
  );
  return on;
}

/** What has come down of it, around its feet. */
function rubble(on: Sketch, reach: number): Sketch {
  for (let i = 0; i < 9; i++) {
    const turn = i / 9 + 0.05,
      size = 3 + ((i * 5) % 4);
    const [x, y] = [
      X + Math.cos(turn * Math.PI * 2) * reach,
      Y + 2 + Math.max(-0.2, Math.sin(turn * Math.PI * 2)) * reach * 0.24,
    ];
    on.ball(x, y, size, size * 0.72, ROCK.slice(0, 3), { edge: INK });
  }
  return on;
}

function crag(spires: readonly Spire[], reach: number): Pose {
  const body = blank().ball(X + 5, Y + 3, reach + 6, reach * 0.36, [EARTH]);
  // From the furthest to the closest.
  for (const one of spires.toSorted((a, b) => a.dy - b.dy)) spire(body, one);
  return { body: rubble(body, reach) };
}
const CRAGS: readonly Pose[] = [
  crag(
    [
      { dx: -22, dy: -10, wide: 40, tall: 62, lean: 4 },
      { dx: 14, dy: -14, wide: 46, tall: 88, lean: -3 },
      { dx: -2, dy: 0, wide: 44, tall: 44 },
      { dx: 36, dy: -2, wide: 32, tall: 38, lean: -4 },
    ],
    50,
  ),
  crag(
    [
      { dx: -14, dy: -8, wide: 44, tall: 76, lean: 6 },
      { dx: 20, dy: -6, wide: 38, tall: 52, lean: -5 },
      { dx: -30, dy: 0, wide: 28, tall: 30, lean: 3 },
      { dx: 6, dy: 3, wide: 34, tall: 28 },
    ],
    44,
  ),
  crag(
    [
      { dx: -8, dy: -4, wide: 34, tall: 44, lean: -4 },
      { dx: 16, dy: 0, wide: 30, tall: 30, lean: 3 },
    ],
    30,
  ),
];

/** The sun that somebody cut in the rock. By night it is dark, and it shines when it gets there. */
function sun(on: Sketch, x: number, y: number, color: Color, shade: Color): Sketch {
  on.ball(x, y, 6, 7, [color]).ball(x, y, 3.4, 4.2, [shade]);
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2;
    on.tube(
      [
        [x + Math.cos(turn) * 9, y + Math.sin(turn) * 10],
        [x + Math.cos(turn) * 13, y + Math.sin(turn) * 14.5],
      ],
      [1, 0.7],
      [color],
    );
  }
  return on;
}
const CARVED = { x: X - 4, y: Y - 58 };
function gate(lit: number): Pose {
  const body = blank().ball(X + 6, Y + 4, 58, 18, [EARTH]);
  for (const one of [
    { dx: -2, dy: -8, wide: 74, tall: 112, lean: 5 },
    { dx: 36, dy: 0, wide: 34, tall: 58, lean: -4 },
    { dx: -34, dy: 1, wide: 30, tall: 42, lean: 5 },
  ])
    spire(body, one);
  sun(rubble(body, 50), CARVED.x, CARVED.y, ROCK[0], ROCK[2]);
  if (lit === 0) return { body };
  const glow = sun(blank(), CARVED.x, CARVED.y, lit === 1 ? SUN[2] : SUN[4], lit === 1 ? SUN[1] : SUN[3]);
  return { body, glow: lit === 3 ? star(glow, CARVED.x, CARVED.y, 20, SUN[4], 1) : glow };
}

/** Pairs of eyes in the dark. Each number: 0 shut, 1 half open, 2 open. */
function eyes(open: readonly number[]): Pose {
  const glow = blank();
  for (const [i, [dx, dy]] of [
    [-20, -40],
    [16, -62],
    [30, -22],
    [-6, -16],
  ].entries()) {
    if (!open[i]) continue;
    for (const side of [0, 5]) glow.rect(X + dx + side, Y + dy, 2, open[i], SIGNS.eye);
  }
  return { glow };
}

/** They climb over the edge: claws, then backs, and more and more eyes. The dust is what they tear. `t` from 0 to 1. */
function horde(t: number, frame: number): Pose {
  const body = blank(),
    glow = blank();
  for (let i = 0; i < 3; i++) {
    const late = ((i * 0.618) % 1) * 0.4,
      up = Math.max(0, Math.min(1, (t - late) * 2.4));
    if (up <= 0) continue;
    const size = 8 + ((i * 5) % 4),
      x = X - 14 + i * 14,
      heave = Math.round(Math.sin(frame * 1.9 + i * 2.3) * 1.4);
    const y = Y + 2 - (size + ((i * 7) % 5)) * up + heave;
    for (const side of [-1, 1]) {
      const reach = (6 + ((i + frame) % 2) * 2) * up;
      body.tube(
        [
          [x + side * size * 0.6, y + 2],
          [x + side * (size + 3), y - reach],
          [x + side * (size + 5), y + 2],
        ],
        [1.7, 0.7],
        CLAW.slice(1, 4),
        { edge: INK },
      );
    }
    body.ball(x, y, size, size * 0.8, CLAW.slice(0, 3), { edge: INK });
    if (up < 0.6) continue;
    // Before they jump, they all look alike.
    const color = t > 0.84 ? SIGNS.spark : SIGNS.eye,
      open = (frame + i * 3) % 7 === 0 ? 1 : 2;
    for (const side of [-3, 2]) glow.rect(x + side, y - 2, 2, open, color);
  }
  // Nothing of them is seen under the edge.
  body.repaint((color, _, y) => (y > Y + 1 ? null : color));
  for (let i = 0; i < 5; i++) {
    const age = ((frame * 0.31 + i * 0.37) % 1) * (0.5 + t * 0.5),
      size = (4.4 - age * 3) * Math.min(1, t * 4);
    if (size < 0.8) continue;
    body.ball(X - 24 + i * 12 + age * ((i % 3) - 1) * 6, Y + 1 - age * 9, size, size * 0.75, DUST.slice(1, 5));
  }
  return { body, glow };
}

/** Of its frames. */
const HORDE = 10;
const one = { ticks: 1, outline: false } as const;
export default {
  pack: 'pass',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    crag: film(CRAGS, one),
    gate: film([gate(0)], one),
    /** The light gets to the sun cut in it. */
    gateLit: film([gate(1), gate(2), gate(3), gate(2)], { ticks: [4, 4, 5, 6], outline: false }),
    eyes: film(
      [
        eyes([2, 0, 0, 0]),
        eyes([2, 1, 0, 2]),
        eyes([1, 2, 0, 2]),
        eyes([0, 2, 1, 2]),
        eyes([0, 2, 2, 0]),
        eyes([2, 1, 2, 0]),
      ],
      { ticks: [22, 9, 26, 7, 30, 12], loop: true, outline: false },
    ),
    /** It lasts as long as the warning of an assault. */
    horde: film(
      Array.from({ length: HORDE }, (_, i) => horde((i + 0.5) / HORDE, i)),
      { ticks: 7.5, outline: false },
    ),
  },
} satisfies EntityDrawing;
