import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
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
import { Sketch } from '../sketch.ts';

// Long and low, with two hind legs higher than its back. It jumps instead of walking. It looks to the right.

const SIZE = { width: 54, height: 40 };
const [X, Y] = [25, 34];
const { locust: SKIN, locustWing: WING } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Pixels over the ground. */
  up?: number;
  /** In turns: its head goes up with it. */
  pitch?: number;
  /** From 0 to 1: its hind legs are stretched behind it. Below 0, folded tight. */
  spring?: number;
  /** From 0 to 1: its wings are open. */
  wings?: number;
  /** Pixels that its head is out, and down. */
  reach?: number;
  low?: number;
  /** How open its mouth is, from 0 to 1. */
  mouth?: number;
  /** Where its feelers are, in turns. */
  late?: number;
  squashed?: number;
  shut?: boolean;
}

function locust(how: Doing = {}): Required<Pose> {
  const { up = 0, pitch = 0, spring = 0, wings = 0, reach = 0, low = 0, mouth = 0, late = 0 } = how;
  const { squashed = 0, shut = false } = how;
  const body = blank(),
    glow = blank();
  const base = { x: X, y: Y - 7 - up + squashed * 2 };
  const [c, s] = [Math.cos(pitch * Math.PI * 2), Math.sin(pitch * Math.PI * 2)];
  /** A point of its body, which turns whole. */
  const at = (x: number, y: number): [number, number] => [base.x + x * c + y * s, base.y - x * s + y * c];

  const hind = (near: boolean): void => {
    const off = near ? 0 : -2.5,
      ramp = near ? SKIN.slice(1) : SKIN.slice(0, 3);
    const hip = at(0 + off, 0.5),
      knee = at(-7 + off - spring * 4, -9 + spring * 11 + squashed * 3);
    const [fx, fy] = up > 1 ? at(-11 + off - spring * 7, 3 + spring * 2) : [X - 10 + off, Y - (near ? 0.5 : 2)];
    body.tube([hip, at(-3 + off, -5 + spring * 5), knee], [2.6, 1], ramp, near ? { edge: INK } : {});
    body.tube([knee, [fx, fy]], [0.9, 0.7], [ramp[1]]);
    body.tube(
      [
        [fx, fy],
        [fx + 2.5, fy + (up > 1 ? 1 : 0)],
      ],
      [0.7, 0.5],
      [ramp[0]],
    );
  };
  hind(false);
  for (const [x, back] of [
    [2.5, 0],
    [5.5, 1],
  ]) {
    const [hx, hy] = at(x, 2);
    body.tube(
      [
        [hx, hy],
        [hx + 1.5 - up * 0.3 - back, up > 1 ? hy + 4 : Y - 0.5 - back],
      ],
      [0.8, 0.6],
      [SKIN[1]],
    );
  }

  body.tube([at(-13, 2 + squashed), at(-4, 3), at(5, 0.5)], [1.5, 2.8, 3.8], SKIN, { edge: INK });
  for (const k of [0, 1, 2]) body.dot(...at(-9 + k * 3, 3.6), SKIN[0]);
  // Shut, its wings lie on its back. Open, they are behind it all.
  if (wings > 0)
    for (const side of [1, 0])
      body.tube(
        [at(2, -2), at(-3 - side * 4, -8 - wings * 3), at(-7 - side * 5, -11 * wings - 3 + side * 5)],
        [1, 3.4, 1],
        WING,
        { edge: INK },
      );
  else body.tube([at(-14, 0), at(-5, -3.2), at(3, -2.6)], [0.8, 2], WING, { edge: INK });

  const head = at(8.5 + reach, -1 + low);
  body.ball(head[0], head[1], 4, 4.5, SKIN, { edge: INK });
  for (const side of [-1, 1])
    body.rect(head[0] + 1.5 + side * (0.6 + mouth), head[1] + 3.6 + mouth * 0.6, 1, 2, SKIN[side < 0 ? 0 : 1]);
  if (mouth > 0.4) body.rect(head[0] + 0.6, head[1] + 3, 2, 2, RAMPS.maw[0]);
  const droop = wave(late) * 1.2;
  // One goes up and the other one ahead, so that they are seen as two.
  for (const [x, y] of [
    [3 - wings * 5, -11],
    [9 - wings * 4, -5],
  ])
    body.tube(
      [
        [head[0] + 1, head[1] - 3.5],
        [head[0] + x * 0.5, head[1] + y * 0.95],
        [head[0] + x, head[1] + y + droop],
      ],
      [0.5],
      [SKIN[1]],
    );
  if (shut) body.rect(head[0], head[1] - 1, 3, 1, INK);
  else {
    glow.rect(head[0], head[1] - 2.4, 2, 3, mouth > 0.8 ? SIGNS.spark : SIGNS.eye);
    body.dot(head[0] + 1, head[1] + 0.6, INK).rect(head[0] - 1, head[1] - 3.4, 4, 1, SKIN[0]);
  }
  hind(true);
  return { ground: shadow(blank(), X - 1 + reach * 0.4, Y, 11 - Math.min(5, up * 0.45)), body, glow };
}

/** What it is eating jumps from its mouth. */
function chewing(how: Doing, t: number): Pose {
  const { body, ...rest } = locust(how);
  burst(body, X + 13, Y - 3, t, {
    angles: [0.6, 0.72, 0.82, 0.95],
    reach: 9,
    fall: 7,
    rise: 2,
    size: 1.7,
    ramp: RAMPS.leaf.slice(1, 4),
  });
  return { ...rest, body };
}

function climbing(under: number, crumbs: number, how: Doing): Pose {
  const { body, glow } = locust(how);
  const out = {
    ground: shadow(blank(), X, Y, 10 - under * 0.4),
    body: buried(blank().add(body, 0, under), Y + 1),
    glow: buried(blank().add(glow, 0, under), Y + 1),
  };
  burst(out.body, X + 1, Y - 1, crumbs, {
    angles: [0.55, 0.64, 0.74, 0.84, 0.95],
    reach: 15,
    fall: 9,
    size: 1.8,
    ramp: RAMPS.shell.slice(1, 4),
  });
  return out;
}

/** Its body goes to pieces, and its hind legs, by far the longest, still kick. */
function pieces(t: number): Pose {
  const body = burst(blank(), X, Y - 7, t, {
    angles: around(7, 0.05),
    reach: 15,
    flat: 0.6,
    fall: 7,
    rise: 3,
    size: 3.6,
    ramp: SKIN.slice(1),
  });
  for (const side of [-1, 1]) {
    const x = X + side * (6 + 10 * t),
      y = Y - 2 - 12 * Math.sin((0.25 + t * 0.75) * Math.PI);
    const turn = side * (0.6 + t * 2.6);
    body.tube(
      [
        [x, y],
        [x + Math.cos(turn) * 4, y - Math.sin(turn) * 4],
        [x + Math.cos(turn + 1.3) * 7, y - Math.sin(turn + 1.3) * 5],
      ],
      [1.4, 0.6],
      SKIN.slice(0, 3),
    );
  }
  return { body };
}

export default {
  pack: 'day',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film(
      cycle(4, (late) => locust({ late, up: 0.4 + 0.4 * wave(late) })),
      { ticks: 6, loop: true },
    ),
    /** It gathers itself, jumps with its legs behind it and lands on the front ones. */
    walk: film(
      [
        locust({ spring: -0.15, squashed: 0.8, pitch: 0.02, late: 0 }),
        locust({ spring: 0.9, up: 5, pitch: 0.08, wings: 0.4, late: 0.2 }),
        locust({ spring: 0.7, up: 8, wings: 0.9, late: 0.4 }),
        locust({ spring: 0.2, up: 4, pitch: -0.05, wings: 0.5, late: 0.6 }),
        locust({ squashed: 1, pitch: -0.03, low: 1, late: 0.8 }),
      ],
      { ticks: [3, 2, 3, 2, 2], loop: true },
    ),
    /** At the heart: it opens its wings, holds and bites on frame 3. */
    bite: film(
      [
        locust({ squashed: 0.7, spring: -0.1 }),
        locust({ reach: -2, pitch: 0.05, wings: 0.7, mouth: 0.6 }),
        locust({ reach: -3, pitch: 0.08, wings: 1, mouth: 1, late: 0.2 }),
        locust({ reach: 5, low: 2, pitch: -0.05, wings: 0.3, spring: 0.4, mouth: 1 }),
        locust({ reach: 3, low: 2, squashed: 0.6 }),
        locust({ reach: 1, low: 0.5 }),
      ],
      { ticks: [2, 3, 7, 3, 3, 3], impact: 3 },
    ),
    /** With its head in the plant: it tears, pulls and chews. */
    eat: film(
      [
        chewing({ reach: 3, low: 4, pitch: -0.03, mouth: 0.7, late: 0 }, 0.75),
        chewing({ reach: 4, low: 5, pitch: -0.04, late: 0.25 }, 0.15),
        chewing({ reach: 1.5, low: 1.5, mouth: 0.5, late: 0.5 }, 0.35),
        chewing({ reach: 2, low: 2, late: 0.75 }, 0.55),
      ],
      { ticks: [3, 2, 3, 2], loop: true },
    ),
    birth: film(
      [
        climbing(15, 0.25, { pitch: 0.08, late: 0.2 }),
        climbing(8, 0.45, { pitch: 0.1 }),
        climbing(2, 0.7, { pitch: 0.06, mouth: 0.5 }),
        locust({ up: 6, spring: 0.8, wings: 1, pitch: 0.04 }),
        locust({ squashed: 1, low: 1 }),
      ],
      { ticks: [3, 3, 2, 4, 3] },
    ),
    hurt: film(sparks(blank, X + 1, Y - 9, 8), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-9, 7, 9],
        [6, 6, 8],
        [-2, 10, 12],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        struckDown(locust({ reach: -3, pitch: 0.06, wings: 0.8 })),
        whole(locust({ squashed: 1, low: 2, spring: 0.3, wings: 0.4, shut: true })),
        pieces(0.25),
        pieces(0.55),
        pieces(0.9),
      ],
      { ticks: [2, 2, 2, 3, 3] },
    ),
  },
} satisfies EntityDrawing;
