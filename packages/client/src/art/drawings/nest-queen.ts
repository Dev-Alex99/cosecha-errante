import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import {
  around,
  blaze,
  buried,
  burst,
  cycle,
  film,
  shadow,
  sparks,
  struckDown,
  wave,
  whole,
  type Pose,
} from '../parts.ts';
import { Sketch, mix } from '../sketch.ts';

// The mother of the nests: she carries one on her back, with somebody looking out of it, on the body of a tick as big as
// four people. Until issue #101 draws her for good. She looks to the right.

const SIZE = { width: 190, height: 132 };
const [X, Y] = [108, 112];
const { stone: STONE, stripe: DARK, tick: HIDE, maw: MAW, linen: LINEN, leaf: LEAF } = RAMPS;
const PAPER = [DARK[1], RAMPS.wasp[0], STONE[0], RAMPS.wasp[1], STONE[1]];
/** How far back she is while she eats: her head hangs over the plant. */
const EATS = 45;
const BITES = [1, 2, 3, 4, 5, 6];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Of her step, in turns. Without it, her six feet are on the ground. */
  step?: number;
  /** Pixels that her body is over its place. */
  up?: number;
  /** From 0 to 1: she sits back with her front legs over her head. Below 0, they are nailed to the ground ahead. */
  arms?: number;
  /** From 0 to 1: her head is stretched forward and down, on what she eats. Below 0, thrown back. */
  bite?: number;
  /** How open her jaws are, from 0 to 1. */
  jaws?: number;
  /** From 0 to 1: flat on the ground. */
  flat?: number;
  /** Pixels that she is back, so that what is at her feet is under her jaws. */
  behind?: number;
  /** From 0 to 1, along her body: where what she has swallowed is. */
  gulp?: number;
  eyes?: Color | null;
}

/** From her chest out to a knee, high, and down to the foot, sharp. */
function legs(on: Sketch, near: boolean, chest: { x: number; y: number }, how: Doing): void {
  const { step, arms = 0, flat = 0, bite = 0 } = how;
  const ramp = near ? HIDE.slice(1, 4) : HIDE.slice(0, 2);
  [-1, 0, 1].forEach((place, i) => {
    const turn = (step ?? 0) + (near ? 0 : 0.5) + i * 0.5;
    const swing = step === undefined ? 0 : Math.cos(turn * Math.PI * 2) * 7,
      lift = step === undefined ? 0 : Math.max(0, wave(turn)) * 8;
    const wide = 1 + flat * 0.25;
    const root = { x: chest.x + place * 11 - 4, y: chest.y + (near ? 5 : 1) };
    let foot = { x: X + 2 + place * (near ? 42 : 35) * wide + swing, y: Y - (near ? 1 : 9) - lift };
    let knee = {
      x: X + 2 + place * (near ? 37 : 31) * wide + swing * 0.5,
      y: chest.y - (near ? 13 : 19) + flat * 16 - lift * 0.6,
    };
    if (place === 0) {
      foot.x += near ? -9 : 11;
      knee = { x: foot.x + (near ? -5 : 5), y: chest.y - 3 + flat * 10 - lift * 0.6 };
    }
    if (place === 1) {
      const high = Math.max(0, arms),
        low = Math.max(0, -arms);
      foot = {
        x: mix(foot.x, X + (near ? 47 : 33), high) + low * 16 + bite * 3,
        y: mix(foot.y, chest.y - (near ? 50 : 56), high),
      };
      knee = {
        x: mix(knee.x, X + (near ? 31 : 20), high) + low * 9,
        y: mix(knee.y, chest.y - (near ? 25 : 31), high) + low * 5,
      };
    }
    on.tube(
      [
        [root.x, root.y],
        [knee.x, knee.y],
      ],
      [3.8, 2.9],
      ramp,
      { edge: INK },
    )
      .tube(
        [
          [knee.x, knee.y],
          [foot.x, foot.y],
        ],
        [2.8, 0.9],
        ramp,
        { edge: INK },
      )
      .ball(knee.x, knee.y, 3.3, 3.1, near ? HIDE.slice(1) : HIDE.slice(0, 3));
  });
}

/** What she carries, like those of the day: rows of scales, funnels and a hole from which something looks. */
function brood(
  body: Sketch,
  glow: Sketch,
  at: { x: number; y: number },
  [rx, ry]: readonly [number, number],
  eyes: boolean,
) {
  for (const [dx, dy, wide] of [
    [-20, 24, 4.4],
    [15, 27, 3.8],
    [-3, 34, 5],
  ]) {
    const [x, y] = [at.x + dx, at.y - dy * (ry / 21)];
    body
      .tube(
        [
          [at.x + dx * 0.4, at.y - 9],
          [x, y],
        ],
        [wide + 3, wide],
        PAPER,
        { edge: INK, bias: -0.2 },
      )
      .ball(x, y - 0.5, wide + 1, wide * 0.72, PAPER.slice(2))
      .ball(x, y - 0.5, wide - 0.8, wide * 0.72 - 1, [MAW[0]]);
  }
  const scales = blank().ball(at.x, at.y, rx, ry, PAPER, { bias: -0.2, turn: -0.03 });
  body.ball(at.x, at.y, rx, ry, [PAPER[1]], { edge: INK, turn: -0.03 }).add(
    scales.repaint((color, px, py) => {
      const row = Math.floor((py - at.y + 80) / 6),
        line = Math.floor(py - at.y + 80) % 6;
      const across = (Math.floor(px - at.x + 90) + (row % 2) * 4) % 9;
      const dark = line === 5 ? across > 1 && across < 7 : line === 4 && (across === 0 || across === 1 || across > 6);
      return dark ? PAPER[Math.max(0, PAPER.indexOf(color as (typeof PAPER)[number]) - 1)] : color;
    }),
  );
  const hole = { x: at.x - 3, y: at.y + 1 };
  body.ball(hole.x, hole.y, 9, 8, PAPER.slice(2), { edge: PAPER[0] }).ball(hole.x, hole.y + 0.6, 7, 6, [MAW[0]]);
  if (!eyes) return;
  for (const [dx, dy] of [
    [-3, -1],
    [2, 1],
  ])
    glow.rect(hole.x + dx - 1, hole.y + dy, 1, 2, SIGNS.eye).rect(hole.x + dx + 1, hole.y + dy, 1, 2, SIGNS.eye);
}

function queen(how: Doing = {}): Required<Pose> {
  const { up = 0, arms = 0, bite = 0, jaws = 0.15, flat = 0, gulp, eyes = SIGNS.eye } = how;
  const body = blank(),
    glow = blank();
  const back = Math.max(0, arms);
  const belly = { x: X - 17 - back * 3, y: Y - 33 - up + flat * 13 + back * 5 };
  const chest = { x: X + 13 - back * 4 + bite * 3, y: Y - 28 - up - back * 9 + flat * 12 + Math.max(0, bite) * 3 };
  const head = {
    x: chest.x + 17 + bite * 10 - back * 5,
    y: chest.y - 6 + Math.max(0, bite) * 17 + Math.min(0, bite) * 8 - back * 9,
  };
  legs(body, false, chest, how);
  brood(body, glow, belly, [29 + flat * 4, 21.5 - flat * 5], eyes !== null);
  // What she has eaten goes back along her, and it is what gives her life.
  if (gulp !== undefined) {
    const [x, y] = [mix(head.x, belly.x - 14, gulp), mix(head.y + 2, belly.y + 6, gulp)];
    glow
      .ball(x, y, 7, 5.6, [LEAF[2]])
      .ball(x, y, 5, 3.8, [LEAF[3]])
      .ball(x - 1, y - 1, 2.4, 1.8, [LEAF[4]]);
  }
  body.ball(chest.x, chest.y, 14.5, 12 - flat * 2, HIDE, { edge: INK, bias: -0.12 });
  // A ruff of thorns between her and what she carries.
  for (const [dx, dy, far] of [
    [-9, -9, 9],
    [-3, -11, 12],
    [4, -10, 10],
  ])
    body.tube(
      [
        [chest.x + dx, chest.y + dy + 3],
        [chest.x + dx - 2, chest.y + dy - far * 0.5],
        [chest.x + dx - 6, chest.y + dy - far],
      ],
      [2.6, 0.6],
      HIDE.slice(2),
      { edge: INK },
    );
  legs(body, true, chest, how);
  // Her jaws open to the sides and close on what is ahead.
  for (const side of [-1, 1]) {
    const wide = side * (2.4 + jaws * 6);
    body.tube(
      [
        [head.x + 5, head.y + 4 + side * 2],
        [head.x + 14, head.y + 5 + wide * 1.5],
        [head.x + 19 - jaws * 4, head.y + 6 + wide * 0.5],
      ],
      [2.7, 0.7],
      LINEN.slice(1),
      { edge: INK },
    );
  }
  body.ball(head.x, head.y, 11, 9, HIDE.slice(1), { edge: INK });
  if (jaws > 0.5) body.ball(head.x + 6, head.y + 4, 3.6, 2.8, [MAW[1]]);
  // A crown, so that nobody takes her for another tick.
  for (const [dx, far] of [
    [-6, 8],
    [0, 12],
    [6, 8],
  ])
    body.tube(
      [
        [head.x + dx * 0.8, head.y - 6],
        [head.x + dx * 1.2, head.y - 8 - far],
      ],
      [2.2, 0.5],
      LINEN.slice(1),
      { edge: INK },
    );
  for (const [dx, dy, size] of [
    [-3, -2, 2],
    [3, -3, 3],
    [7, -1, 2],
    [0, 2, 2],
  ]) {
    if (eyes) glow.rect(head.x + dx, head.y + dy, size, size, eyes);
    else body.rect(head.x + dx, head.y + dy + 1, size, 1, INK);
  }
  const ground = shadow(blank(), X, Y - 1, 48 + flat * 5 - back * 3 - up * 0.6, 13);
  const { behind = 0 } = how;
  if (behind === 0) return { ground, body, glow };
  return {
    ground: blank().add(ground, -behind),
    body: blank().add(body, -behind),
    glow: blank().add(glow, -behind),
  };
}

/** Over the edge: what is under it is not seen, and bits of shell jump. */
function climbing(under: number, crumbs: number, how: Doing): Pose {
  const { body, glow } = queen(how);
  const out = { body: buried(blank().add(body, 0, under), Y), glow: buried(blank().add(glow, 0, under), Y) };
  burst(out.body, X, Y - 3, crumbs, {
    angles: [0.52, 0.57, 0.63, 0.7, 0.8, 0.87, 0.93, 0.98],
    reach: 52,
    fall: 14,
    size: 4,
    ramp: RAMPS.shell.slice(1, 5),
  });
  return under < 20 ? { ...out, ground: shadow(blank(), X, Y - 1, 48 - under, 13) } : out;
}

/** The nest breaks first, and all that she had eaten comes out of it as light. */
function pieces(t: number): Pose {
  const body = burst(blank(), X - 10, Y - 34, t, {
    angles: around(15, 0.02),
    reach: 62,
    flat: 0.55,
    fall: 10,
    rise: 12,
    size: 11,
    ramp: PAPER,
  });
  burst(body, X + 18, Y - 26, t, {
    angles: around(9, 0.06),
    reach: 48,
    flat: 0.6,
    fall: 14,
    rise: 9,
    size: 8,
    ramp: HIDE,
  });
  const glow = burst(blank(), X, Y - 32, t, {
    angles: around(12, 0.04),
    reach: 70,
    rise: 16,
    size: 7,
    ramp: RAMPS.fire.slice(1),
  });
  return { ground: shadow(blank(), X, Y - 1, 46 * (1 - t), 13 * (1 - t)), body, glow };
}

export default {
  pack: 'boss',
  provisional: true,
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film([queen(), queen({ up: 0.8 }), queen({ up: 1.4, jaws: 0.3 }), queen({ up: 0.8 })], {
      ticks: [12, 5, 10, 5],
      loop: true,
    }),
    walk: film(
      cycle(6, (step) => queen({ step, up: Math.abs(Math.cos(step * Math.PI * 2)) * 2.4 })),
      { ticks: 4, loop: true },
    ),
    climb: film(
      [
        climbing(96, 0.15, { arms: 0.6 }),
        climbing(88, 0.4, { arms: 0.9 }),
        climbing(74, 0.2, { arms: 0.7, jaws: 0.4 }),
        climbing(70, 0.5, { arms: 1, jaws: 0.4 }),
        climbing(46, 0.2, { arms: 0.8, jaws: 0.7 }),
        climbing(40, 0.45, { arms: 1, jaws: 0.8 }),
        climbing(16, 0.25, { arms: 0.3, jaws: 0.6 }),
        climbing(0, 0.6, { flat: 0.6, jaws: 0.3 }),
        queen({ arms: 0.7, jaws: 1, bite: -0.7, eyes: SIGNS.spark }),
        queen({ arms: 0.6, jaws: 1, bite: -0.8, up: 1, eyes: SIGNS.spark }),
        queen({ flat: 0.2 }),
      ],
      { stays: true, ticks: [16, 9, 12, 8, 10, 7, 6, 5, 8, 12, 6] },
    ),
    dive: film(
      [
        queen({ flat: 0.7, jaws: 0.9, bite: -0.5 }),
        queen({ arms: 0.5, jaws: 1, bite: -1, up: 2 }),
        climbing(12, 0.2, { arms: 0.4, jaws: 0.7 }),
        climbing(38, 0.35, { arms: 0.8 }),
        climbing(66, 0.55, { arms: 1 }),
        climbing(94, 0.8, { arms: 1 }),
      ],
      { stays: true, ticks: [5, 9, 5, 5, 5, 7] },
    ),
    /** The 72 ticks that a plant lasts: she goes back a step, and her jaws close on it six times. */
    eat: film(
      [
        queen({ bite: -0.3, jaws: 0.8, behind: 12, up: 2 }),
        ...BITES.flatMap(() => [
          queen({ bite: 0.8, jaws: 1, behind: EATS }),
          queen({ bite: 1, jaws: 0, behind: EATS, flat: 0.1 }),
          queen({ bite: 0.55, jaws: 0.1, behind: EATS, up: 1.5 }),
        ]),
      ],
      { stays: true, ticks: [6, ...BITES.flatMap(() => [4, 3, 4])] },
    ),
    swallow: film(
      [
        queen({ bite: -0.4, jaws: 0, gulp: 0, behind: 16 }),
        queen({ bite: -0.5, jaws: 0, gulp: 0.35, up: 1, behind: 7 }),
        queen({ gulp: 0.7, up: 2 }),
        queen({ gulp: 1, up: 3 }),
      ],
      { stays: true, ticks: [6, 5, 5, 5] },
    ),
    /** Thrown back, with nothing in her jaws. */
    reel: film(
      [
        queen({ bite: -1, jaws: 1, arms: 0.45, eyes: null }),
        queen({ bite: -0.8, jaws: 0.8, flat: 0.4, eyes: null }),
        queen({ bite: 0.2, jaws: 0.5, flat: 0.7, eyes: null }),
        queen({ bite: 0.1, jaws: 0.4, flat: 0.55, eyes: null }),
        queen({ flat: 0.25 }),
      ],
      { stays: true, ticks: [6, 6, 9, 9, 6] },
    ),
    /** She sits back, holds her front legs over her head, shaking, and they land on frame 5. */
    raise: film(
      [
        queen({ flat: 0.5 }),
        queen({ arms: 0.6, jaws: 0.4 }),
        queen({ arms: 1, jaws: 0.8, eyes: SIGNS.spark }),
        queen({ arms: 1.04, up: 1, jaws: 1, eyes: SIGNS.spark }),
        queen({ arms: 1, jaws: 1, up: 2, eyes: SIGNS.spark }),
        queen({ arms: -1, flat: 0.9, jaws: 0.8, bite: 0.4, eyes: SIGNS.spark }),
        queen({ arms: -0.8, flat: 0.6, jaws: 0.4, bite: 0.2 }),
        queen({ arms: -0.2, flat: 0.2 }),
      ],
      { ticks: [5, 5, 7, 7, 6, 4, 4, 4], impact: 5 },
    ),
    /** Over the heart: her head goes back with the jaws wide open, and falls on it on frame 4. */
    gnaw: film(
      [
        queen({ flat: 0.2, jaws: 0.4 }),
        queen({ bite: -0.7, jaws: 0.8, arms: 0.25 }),
        queen({ bite: -1.1, jaws: 1, arms: 0.35, eyes: SIGNS.spark }),
        queen({ bite: -1.2, jaws: 1, arms: 0.4, up: 1, eyes: SIGNS.spark }),
        queen({ bite: 1.3, jaws: 0.9, flat: 0.4, eyes: SIGNS.spark }),
        queen({ bite: 1.2, jaws: 0, flat: 0.5 }),
        queen({ bite: 0.4, jaws: 0.1 }),
      ],
      { ticks: [5, 5, 7, 7, 3, 5, 4], impact: 4 },
    ),
    hurt: film(sparks(blank, X + 4, Y - 32, 18), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-32, 34, 20],
        [-8, 46, 26],
        [16, 34, 20],
        [34, 26, 14],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    /** The biggest one there is: she stops, falls to the ground, shines through every crack and breaks. */
    die: film(
      [
        struckDown(queen({ bite: -0.6, jaws: 1, arms: 0.4 })),
        whole(queen({ bite: -1, jaws: 1, arms: 0.7, up: 2, eyes: SIGNS.spark })),
        whole(queen({ bite: -0.4, jaws: 1, flat: 0.5, eyes: null })),
        whole(queen({ bite: 0.6, jaws: 0.6, flat: 1, eyes: null })),
        struckDown(queen({ bite: 0.6, jaws: 0.6, flat: 1 })),
        pieces(0.12),
        pieces(0.3),
        pieces(0.5),
        pieces(0.72),
        pieces(0.93),
      ],
      { ticks: [3, 9, 6, 8, 3, 3, 3, 4, 4, 4] },
    ),
  },
} satisfies EntityDrawing;
