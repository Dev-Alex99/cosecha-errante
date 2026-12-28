import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, blaze, buried, burst, cycle, film, flashed, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch, mix } from '../sketch.ts';

// A round back that carries it all, and a small face low in front. It looks to the right.

const SIZE = { width: 44, height: 34 };
const [X, Y] = [21, 28];
const HIDE = RAMPS.tick;
const FANG = RAMPS.linen[3];

interface Doing {
  /** Of its step, in turns. Without it, its six feet are on the ground. */
  step?: number;
  /** Pixels that the back is over its place. */
  up?: number;
  /** From 0 to 1: it shrinks back with its front legs up and its fangs open. */
  wound?: number;
  /** From 0 to 1: it is stretched forward, on what it bites. */
  bite?: number;
  /** From 0 to 1: flat on the ground, with its legs wide. */
  squashed?: number;
  shut?: boolean;
}

/** Each leg goes from the back out to a knee and down to the foot. The far ones are painted first. */
function legs(on: Sketch, near: boolean, back: { x: number; y: number }, how: Doing): void {
  const { step, wound = 0, bite = 0, squashed = 0 } = how;
  [-1, 0, 1].forEach((place, i) => {
    const turn = (step ?? 0) + (near ? 0 : 0.5) + i * 0.5;
    const swing = step === undefined ? 0 : Math.cos(turn * Math.PI * 2) * 3,
      lift = step === undefined ? 0 : Math.max(0, wave(turn)) * 3;
    const wide = 1 + squashed * 0.25;
    // Where it rests: the far ones are higher on the screen and closer to the middle.
    let foot = { x: X + place * (near ? 12 : 10) * wide + swing - bite * 5, y: Y - (near ? 0.5 : 4.5) - lift };
    let knee = { x: back.x + place * (near ? 11 : 10) * wide + swing * 0.5, y: back.y + (near ? 1 : -3) - lift * 0.7 };
    if (place === 0) {
      foot.x += near ? -1 : 3;
      knee = { x: (back.x + foot.x) / 2 + (near ? -1 : 2), y: back.y + 4 - lift * 0.5 };
    }
    if (place === 1) {
      foot = { x: mix(foot.x, X + (near ? 16 : 7), wound) + bite * 9, y: mix(foot.y, Y - (near ? 16 : 21), wound) };
      knee = { x: mix(knee.x, X + (near ? 12 : 8), wound) + bite * 5, y: mix(knee.y, Y - (near ? 9 : 14), wound) };
    }
    on.tube(
      [
        [back.x + place * 5, back.y + 1],
        [knee.x, knee.y],
      ],
      [0.95, 0.75],
      [HIDE[near ? 2 : 1]],
    );
    on.tube(
      [
        [knee.x, knee.y],
        [foot.x, foot.y],
      ],
      [0.7, 0.5],
      [HIDE[near ? 2 : 1]],
    );
  });
}

function tick(how: Doing = {}): Pose {
  const { up = 0, wound = 0, bite = 0, squashed = 0, shut = false } = how;
  const ground = new Sketch(SIZE.width, SIZE.height),
    body = new Sketch(SIZE.width, SIZE.height),
    glow = new Sketch(SIZE.width, SIZE.height);
  const back = { x: X - 2 - wound * 3 + bite * 3, y: Y - 8.5 - up - wound * 1.5 + bite * 1.5 + squashed * 3 };
  const face = { x: X + 5.5 - wound * 2 + bite * 7.5, y: Y - 5 - up * 0.4 - wound * 3 + bite * 0.5 + squashed * 1.5 };
  shadow(ground, X + bite * 3 - wound, Y, 10 + bite * 2 + squashed * 2 - up * 0.5);

  legs(body, false, back, how);
  const [rx, ry] = [7.6 - wound * 0.7 + bite * 1.9 + squashed * 2, 6.7 + wound * 0.7 - bite * 1.5 - squashed * 2.4];
  body.ball(back.x, back.y, rx, ry, HIDE, {
    edge: INK,
    bias: -0.14,
    turn: wound * -0.06 + bite * 0.03,
  });
  // The pattern of its back, which turns with it.
  for (const [dx, dy] of [
    [-4, 0],
    [-1, -2],
    [2, 0],
    [-2, 3],
  ])
    body.rect(back.x + (dx * rx) / 7.6, back.y + (dy * ry) / 6.7, 2, 1, HIDE[1]);
  legs(body, true, back, how);

  body.ball(face.x, face.y, 4.4, 3.4, HIDE.slice(1, 4), { edge: INK });
  const open = wound + bite * 0.6;
  for (const side of [-1, 1]) {
    const x = face.x + 1 + side * 1.6;
    // They curve inwards, and open sideways.
    const root = x + side * (0.6 + open);
    body.rect(root, face.y + 2.6, 1, 2, FANG).dot(root - (open > 0.5 ? 0 : side), face.y + 4.6, FANG);
    if (shut) body.rect(x - 1, face.y - 1, 2, 1, INK);
    else glow.rect(x - 1, face.y - 1.6, 2, 2, wound > 0.5 || bite > 0.5 ? SIGNS.spark : SIGNS.eye);
  }
  if (!shut) for (const side of [-1, 1]) body.dot(face.x + 1 + side * 1.6 - (side < 0 ? 0 : 1), face.y + 0.4, INK);
  return { ground, body, glow };
}

/** Its eyes are part of the body in what happens to it when it no longer looks. */
function whole({ ground, body, glow }: Pose): Pose {
  return { ground, body: glow ? body!.add(glow) : body };
}

/** Climbs out: what is under the edge is not seen, and crumbs of shell jump at both sides. */
function climbing(under: number, crumbs: number, how: Doing): Pose {
  const { body, glow } = tick(how);
  const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
  const out: Required<Pose> = {
    ground: shadow(blank(), X, Y, 10 - under * 0.4),
    body: buried(blank().add(body!, 0, under), Y + 1),
    glow: buried(blank().add(glow!, 0, under), Y + 1),
  };
  if (crumbs < 1)
    burst(out.body, X + 1, Y - 1, crumbs, {
      angles: [0.55, 0.62, 0.72, 0.8, 0.88, 0.95],
      reach: 15,
      fall: 9,
      size: 1.8,
      ramp: RAMPS.shell.slice(1, 4),
    });
  return out;
}

/** What is left of it: its back in pieces, and its legs, which land with the feet up. */
function pieces(t: number): Pose {
  const body = new Sketch(SIZE.width, SIZE.height);
  burst(body, X - 1, Y - 8, t, {
    angles: around(7, 0.07),
    reach: 15,
    flat: 0.62,
    fall: 7,
    rise: 3,
    size: 4,
    ramp: HIDE,
  });
  for (const [side, tall] of [
    [-1, 0],
    [1, 1],
    [-0.45, 2],
    [0.55, 3],
  ]) {
    const x = X + side * (5 + 11 * t),
      y = Y - 2 - 11 * Math.sin((0.25 + t * 0.75) * Math.PI) * (1 - tall * 0.15);
    const turn = side * (t * 2.4 + tall);
    body.tube(
      [
        [x, y],
        [x + Math.cos(turn) * 3.4, y - Math.sin(turn) * 3.4],
      ],
      [0.8, 0.5],
      [HIDE[1]],
    );
  }
  return { body };
}

function spark(frame: number): Pose {
  const glow = new Sketch(SIZE.width, SIZE.height),
    [x, y] = [X + 1, Y - 9];
  if (frame === 0) star(star(glow, x, y, 8, SIGNS.flash, 3), x, y, 4, SIGNS.spark, 1);
  else
    for (const [dx, dy] of [
      [-8, 0],
      [8, 0],
      [0, -8],
      [0, 8],
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
    ])
      glow.rect(
        x + dx * (frame === 1 ? 0.8 : 1.15),
        y + dy * (frame === 1 ? 0.8 : 1.15),
        frame === 1 ? 2 : 1,
        1,
        SIGNS.flash,
      );
  return { glow };
}

export default {
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film([tick(), tick({ up: 0.6 }), tick({ up: 1 }), tick({ up: 0.6, shut: true })], {
      ticks: [14, 5, 12, 4],
      loop: true,
    }),
    walk: film(
      cycle(4, (step) => tick({ step, up: Math.abs(Math.cos(step * Math.PI * 2)) * 1.4 })),
      { ticks: 3, loop: true },
    ),
    /** From the warning to the way back: it shrinks, holds with its legs up and lands on frame 3. */
    bite: film(
      [
        tick({ squashed: 0.5 }),
        tick({ wound: 0.7, up: 1 }),
        tick({ wound: 1, up: 2 }),
        tick({ bite: 1 }),
        tick({ bite: 0.75, squashed: 0.5 }),
        tick({ bite: 0.2, up: 1 }),
      ],
      { ticks: [2, 2, 8, 3, 3, 3], impact: 3 },
    ),
    birth: film(
      [
        climbing(14, 0.3, { wound: 1 }),
        climbing(8, 0.45, { wound: 1 }),
        climbing(3, 0.65, { wound: 0.5 }),
        climbing(0, 0.85, { squashed: 0.8 }),
        climbing(0, 1, { up: 1.5 }),
      ],
      { ticks: [3, 3, 2, 3, 3] },
    ),
    /** Goes over whatever it is doing. */
    hurt: film([0, 1].map(spark), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-7, 7, 9],
        [5, 5, 8],
        [-1, 9, 13],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        { ...whole(tick({ wound: 0.4 })), body: flashed(whole(tick({ wound: 0.4 })).body!) },
        whole(tick({ squashed: 1, shut: true })),
        pieces(0.25),
        pieces(0.55),
        pieces(0.9),
      ],
      { ticks: [2, 2, 2, 3, 3] },
    ),
  },
} satisfies EntityDrawing;
