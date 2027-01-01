import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, blaze, burst, cycle, film, shadow, sparks, struckDown, wave, whole, type Pose } from '../parts.ts';
import { Sketch, along } from '../sketch.ts';

// A striped belly that hangs and curls forward to spit, and pale wings. It looks to the right, and flies: its feet are
// the point over which it hangs.

const SIZE = { width: 48, height: 46 };
const [X, Y] = [23, 38];
const { wasp: FUR, stripe: STRIPE, wing: WING } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Where its wings are: up (0) or down (1). Folded without it. */
  beat?: number;
  up?: number;
  /** From 0 to 1: its belly comes forward under it. Over 1, it goes past its head. */
  curled?: number;
  /** Pixels that its head and chest are ahead. */
  lean?: number;
  /** How swollen the tip of its belly is. */
  full?: number;
  shut?: boolean;
}

function wings(on: Sketch, x: number, y: number, beat: number, near: boolean): void {
  const angle = (near ? -0.3 : -0.2) + beat * (near ? 0.17 : 0.14),
    long = near ? 8 : 7;
  const [dx, dy] = [Math.cos(angle * Math.PI * 2), Math.sin(angle * Math.PI * 2)];
  on.ball(x + dx * long, y + dy * long, long, 3.3, near ? WING.slice(1) : WING.slice(0, 2), {
    turn: angle,
    edge: WING[0],
    bias: 0.3,
  });
}

function wasp(how: Doing = {}): Required<Pose> {
  const { beat, up = 0, curled = 0, lean = 0, full = 0, shut = false } = how;
  const body = blank(),
    glow = blank();
  const chest = { x: X + lean, y: Y - 13 - up };
  if (beat !== undefined) wings(body, chest.x + 1, chest.y - 3, beat, false);

  // Its belly, from the waist to the sting: hanging behind or curled under its head.
  const path = [
    [chest.x - 2, chest.y + 1],
    [chest.x - 10 + curled * 2, chest.y + 1.5],
    [chest.x - 10 + curled * 7, chest.y + 11],
    [chest.x - 4 + curled * 12, chest.y + 11 - curled * 1.5],
  ] as const;
  const [tipX, tipY] = along(path, 1);
  body.tube(
    [
      [tipX, tipY],
      [tipX + 3 + curled * 2, tipY + 1.5 - curled],
    ],
    [1.2, 0.5],
    [FUR[3]],
    { edge: INK },
  );
  const RINGS = 9;
  for (let i = RINGS - 1; i >= 0; i--) {
    const t = i / (RINGS - 1),
      [x, y] = along(path, t);
    const r = 2.6 + 2.2 * Math.sin((0.12 + t * 0.78) * Math.PI) + (t > 0.6 ? full * 1.5 : 0);
    body.ball(x, y, r, r, i % 4 < 2 ? STRIPE : FUR, {
      edge: i === RINGS - 1 ? INK : undefined,
      bias: i % 4 < 2 ? -0.15 : 0.3,
    });
  }

  // Its feet hang, and go up when it curls.
  for (const k of [-1, 0, 1])
    body.tube(
      [
        [chest.x + k * 2.2, chest.y + 3],
        [chest.x + k * 2.6 + 1 - curled * 2, chest.y + 7 - curled],
      ],
      [0.6, 0.5],
      [STRIPE[1]],
    );
  // Light as its head: whoever does not see blue takes its purple for the floor while the night falls.
  body.ball(chest.x, chest.y, 4.4, 3.9, FUR, { edge: INK, bias: 0.3 });

  const head = { x: chest.x + 5.5, y: chest.y + 0.5 + curled * 0.5 };
  for (const [dx, dy] of [
    [2, -7],
    [5, -5.5],
  ])
    body.tube(
      [
        [head.x + 0.5, head.y - 2],
        [head.x + dx * 0.4, head.y + dy],
        [head.x + dx + 1, head.y + dy + 0.5],
      ],
      [0.7, 0.5],
      [STRIPE[1]],
    );
  body.ball(head.x, head.y, 4, 3.7, FUR, { edge: INK });
  body.dot(head.x + 3, head.y + 3, FUR[0]).dot(head.x + 1, head.y + 3, FUR[0]);
  if (shut) body.rect(head.x, head.y, 3, 1, INK);
  else {
    const x = head.x + 1;
    body.rect(x - 1, head.y - 3, 4, 1, STRIPE[0]);
    glow.rect(x, head.y - 2, 2, 3, curled > 0.5 ? SIGNS.spark : SIGNS.eye);
    body.dot(x + 1, head.y + 1, INK);
  }
  if (beat !== undefined) wings(body, chest.x - 1, chest.y - 3, beat, true);
  return { ground: shadow(blank(), X, Y, 6 - up * 0.3), body, glow };
}

/** Rolled up on itself, as it comes into the world, with shell jumping around. */
function egg(size: number, crumbs: number): Pose {
  const body = blank();
  body.ball(X, Y - 11, 5 * size, 5.5 * size, FUR, { edge: INK });
  for (const side of [-1, 1]) body.ball(X + side * 2.6 * size, Y - 11, 1.2, 4.4 * size, STRIPE);
  return { ground: shadow(blank(), X, Y, 5), body: crumbsOf(body, crumbs) };
}
const crumbsOf = (on: Sketch, t: number): Sketch =>
  burst(on, X, Y - 9, t, {
    angles: around(6, 0.05),
    reach: 15,
    fall: 8,
    size: 1.8,
    ramp: RAMPS.shell.slice(1, 4),
  });

/** Its belly bursts and its wings, which weigh nothing, come down last. */
function pieces(t: number): Pose {
  const body = burst(blank(), X, Y - 11, t, {
    angles: around(8, 0.06),
    reach: 15,
    flat: 0.8,
    fall: 11,
    rise: 2,
    size: 3.6,
    ramp: [STRIPE[0], STRIPE[2], FUR[1], FUR[2]],
  });
  for (const side of [-1, 1])
    body.ball(X + side * (6 + 7 * t), Y - 20 + t * t * 14, 5.5 * (1 - t * 0.35), 2.4, WING, {
      turn: side * (0.1 + 0.12 * wave(t * 1.5)),
      edge: WING[0],
    });
  return { ground: shadow(blank(), X, Y, 5 * (1 - t)), body };
}

export default {
  pack: 'night',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** Its wings go twice for each time that it goes up and down. */
    fly: film(
      cycle(4, (turn, i) => wasp({ beat: i % 2, up: wave(turn) * 0.9, curled: 0.06 * wave(turn + 0.25) })),
      { ticks: 1.5, loop: true },
    ),
    /** Its belly comes forward, swells and spits on frame 4. */
    spit: film(
      [
        wasp({ beat: 0, curled: -0.15, lean: 1 }),
        wasp({ beat: 1, curled: 0.55, lean: -1, up: 1 }),
        wasp({ beat: 0, curled: 1, lean: -2.5, up: 2, full: 0.6 }),
        wasp({ beat: 1, curled: 1, lean: -3, up: 2, full: 1 }),
        wasp({ beat: 0, curled: 1.35, lean: 0.5, up: -1 }),
        wasp({ beat: 1, curled: 0.8, lean: -3.5, up: 1 }),
        wasp({ beat: 0, curled: 0.25, lean: -1 }),
      ],
      { ticks: [2, 2, 4, 4, 2, 3, 4], impact: 4 },
    ),
    birth: film(
      [
        egg(0.7, 0.2),
        egg(1, 0.45),
        {
          ...wasp({ curled: 0.9, up: -2, shut: true }),
          body: crumbsOf(wasp({ curled: 0.9, up: -2, shut: true }).body, 0.7),
        },
        wasp({ beat: 1, curled: 0.5, up: 2 }),
        wasp({ beat: 0, up: 3 }),
        wasp({ beat: 1, up: 1 }),
      ],
      { ticks: [3, 3, 3, 2, 2, 2] },
    ),
    hurt: film(sparks(blank, X + 1, Y - 12, 8), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-7, 7, 9],
        [5, 11, 9],
        [-1, 13, 12],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        struckDown(wasp({ beat: 0, curled: 0.7, lean: -3 })),
        whole(wasp({ beat: 1, curled: 1, lean: -4, up: -2, shut: true })),
        pieces(0.2),
        pieces(0.5),
        pieces(0.85),
      ],
      { ticks: [2, 2, 2, 3, 3] },
    ),
  },
} satisfies EntityDrawing;
