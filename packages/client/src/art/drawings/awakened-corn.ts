import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import { around, blaze, buried, burst, cycle, film, flashed, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch, mix } from '../sketch.ts';

// A whole cob on two roots, with its leaves as arms and its silk as a crown. It looks to the right.

const SIZE = { width: 68, height: 62 };
const [X, Y] = [32, 54];
const { leaf: LEAF, corn: GRAIN, silk: SILK, root: ROOT, maw: MAW } = RAMPS;

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Of its step, in turns. Without it, both feet are on the ground. */
  step?: number;
  /** Where its silk and the tips of its leaves are, in turns: they come after the rest. */
  late?: number;
  /** Pixels that its body is over its place, or under it if it bends its legs. */
  up?: number;
  /** Pixels that its head is ahead. */
  lean?: number;
  /** From 0 to 1: its cheeks are full. */
  puffed?: number;
  /** How high its arms are: 0 as it walks, 1 over its head, -1 behind it. */
  arms?: number;
  /** How open its mouth is, from 0 to 1, and what is seen in it. */
  mouth?: number;
  fire?: boolean;
  /** How much taller than wide it gets. 1 as it is. */
  stretch?: number;
  eyes?: Color | null;
}

/** The rows of grain follow the roundness of the cob, each one half a grain from the last. */
function cob(cx: number, cy: number, rx: number, ry: number): Sketch {
  const one = blank().ball(cx, cy, rx, ry, GRAIN, { bias: -0.06 });
  return one.repaint((color, px, py) => {
    const row = Math.floor((py + 0.5 - (cy - ry)) / 3),
      line = Math.floor(py + 0.5 - (cy - ry)) % 3;
    const round = Math.sqrt(Math.max(0.08, 1 - ((py + 0.5 - cy) / ry) ** 2));
    const across = Math.floor((px + 0.5 - cx) / (0.55 + 0.45 * round) + (row % 2) * 1.5 + 60) % 3;
    const step = GRAIN.indexOf(color as (typeof GRAIN)[number]);
    return line === 0 || across === 0 ? GRAIN[Math.max(0, step - 1)] : color;
  });
}

function corn(how: Doing = {}): Required<Pose> {
  const { step, late = 0, up = 0, lean = 0, puffed = 0, arms = 0, mouth = 0, fire = false, stretch = 1 } = how;
  const { eyes = SIGNS.plantEye } = how;
  const body = blank(),
    glow = blank();
  const foot = Y - up,
    tall = 22 * stretch,
    rx = (7.2 + puffed * 1.2) / Math.sqrt(stretch);
  const middle = { x: X + lean * 0.6, y: foot - 9 - tall / 2 };
  const top = { x: X + lean, y: foot - 9 - tall };

  // Its feet, which carry it: while one is on the ground, the other one goes forward.
  for (const side of [-1, 1]) {
    const turn = (step ?? 0) + (side < 0 ? 0 : 0.5);
    const swing = step === undefined ? side * 0.5 : Math.cos(turn * Math.PI * 2) * 4,
      lift = step === undefined ? 0 : Math.max(0, wave(turn)) * 3;
    const x = X + side * 3.4 + swing,
      y = Y - 1.2 - lift - (side < 0 ? 0.8 : 0);
    const ramp = side < 0 ? ROOT.slice(0, 3) : ROOT;
    body.tube(
      [
        [X + side * 2.6 + lean * 0.2, foot - 8],
        [x - 0.5, (foot - 8 + y) / 2],
        [x, y],
      ],
      [2, 1.5],
      ramp,
      { edge: INK },
    );
    body.tube(
      [
        [x, y],
        [x + 3.4, y + 0.3],
      ],
      [1.4, 1],
      ramp,
    );
  }

  const sway = wave(late) * 1.4;
  const arm = (side: number): void => {
    const root = { x: middle.x + side * 5, y: foot - 14 };
    const reach = 12 - Math.max(0, arms) * 4 + Math.max(0, -arms) * (side < 0 ? 4 : -8);
    const high = arms >= 0 ? mix(12, 25, arms) : mix(12, 3, -arms);
    body.tube(
      [
        [root.x, root.y],
        [root.x + side * reach * 0.9, root.y + 2],
        [root.x + side * reach + sway * 0.4, root.y - high * 0.6],
        [root.x + side * (reach - 3 + arms * 2) + sway, root.y - high],
      ],
      [2.2, 3.4, 0.5],
      side < 0 ? LEAF.slice(0, 4) : LEAF,
      { edge: INK },
    );
  };
  arm(-1);
  // Thrown back, neither of them covers its mouth.
  if (arms < 0) arm(1);

  // The silk is behind the cob, which hides where it starts.
  [-2, -1, 0, 1, 2].forEach((place, i) => {
    const drag = wave(late + i * 0.13) * 1.6 - lean * 0.5;
    body.tube(
      [
        [top.x + place * 1.2, top.y + 2],
        [top.x + place * 2.6, top.y - 4 - puffed * 2],
        [top.x + place * 4.4 + drag, top.y - 4 + Math.abs(place) * 1.8 - puffed * 2],
      ],
      [1.2, 0.6],
      SILK,
      { edge: INK },
    );
  });

  body.ball(middle.x, middle.y, rx, tall / 2 + 1, [GRAIN[2]], { edge: INK });
  body.add(cob(middle.x, middle.y, rx, tall / 2 + 1));
  const face = { x: middle.x + 1.5 + lean * 0.3, y: top.y + 9 * stretch };

  // The husk wraps its lower half.
  for (const side of [-1, 1])
    body.tube(
      [
        [middle.x + side * (rx + 0.5), foot - 18],
        [middle.x + side * 7.2, foot - 10.5],
        [middle.x + side, foot - 7.5],
      ],
      [0.8, 3.6, 2.6],
      side < 0 ? LEAF.slice(1) : LEAF.slice(0, 4),
      { edge: INK },
    );
  body.tube(
    [
      [middle.x + 0.5, foot - 16],
      [middle.x + 1, foot - 11.5],
      [middle.x, foot - 7.5],
    ],
    [0.5, 3.2, 2.4],
    LEAF.slice(1),
    { edge: INK },
  );
  if (arms >= 0) arm(1);

  for (const side of [-1, 1]) {
    const x = face.x + side * 3.3;
    // Its brows fall towards the middle: it is angry.
    body.poly(
      [
        [face.x + side * 0.8, face.y],
        [x + side * 2.8, face.y - 3],
        [x + side * 2.8, face.y + 3],
        [face.x + side * 1.2, face.y + 3],
      ],
      MAW[1],
    );
    if (eyes === null) body.rect(x - 1.5, face.y + 1, 3, 1, INK);
    else {
      glow.rect(x - 1, face.y, 2, 2, eyes);
      body.dot(x - (side < 0 ? 0 : 1), face.y + 2, INK);
    }
  }
  const jaw = { x: face.x + puffed * 0.5, y: face.y + 6 };
  if (puffed > 0)
    for (const side of [-1, 1])
      body.ball(jaw.x + side * (4.4 + puffed * 2.6), jaw.y, 1 + puffed * 2.8, 1 + puffed * 2.6, GRAIN.slice(1), {
        edge: GRAIN[0],
      });
  if (puffed > 0.3) body.ball(jaw.x, jaw.y + 0.5, 1.6, 1.5, [MAW[0]]);
  else if (mouth > 0) {
    body.ball(jaw.x, jaw.y + mouth, 3.6 + mouth * 0.6, 1.4 + mouth * 2.6, [MAW[0]]);
    if (fire) glow.ball(jaw.x, jaw.y + mouth, 2.2, 2.4, [SIGNS.dangerEdge]);
    else
      for (const dx of [-3, -1, 1]) {
        body.rect(jaw.x + dx, jaw.y - 0.6 - mouth, 1, 2, GRAIN[4]);
        if (mouth > 0.5) body.rect(jaw.x + dx + 0.5, jaw.y + 2.4 + mouth, 1, 1, GRAIN[4]);
      }
  } else {
    body.rect(jaw.x - 3, jaw.y - 1, 7, 3, MAW[0]);
    for (const dx of [-3, -1, 1, 3]) body.dot(jaw.x + dx, jaw.y - 1, GRAIN[4]);
    for (const dx of [-2, 2]) body.dot(jaw.x + dx, jaw.y + 1, GRAIN[4]);
  }
  return { ground: shadow(blank(), X + 1, Y, 10.5 - Math.max(0, up) * 0.6), body, glow };
}

const crouch = (deep: number, how: Doing = {}): Pose => corn({ stretch: 1 - deep * 0.22, up: -deep, ...how });

/** Out of the soil, which hides what has not come out yet. It ends shaking its leaves. */
function rising(under: number, how: Doing): Pose {
  const { body, glow, ground } = corn(how);
  return {
    ground: shadow(blank(), X, Y, 8).add(under < 6 ? ground : blank()),
    body: buried(blank().add(body, 0, under), Y),
    glow: buried(blank().add(glow, 0, under), Y),
  };
}

/** Its grains jump off, its husk opens, and its crown and its leaves fall where it was. */
function pieces(t: number): Pose {
  const body = blank();
  burst(body, X, Y - 18, t, {
    angles: around(9, 0.04),
    reach: 20,
    flat: 0.9,
    fall: 9,
    rise: 4,
    size: 3.4,
    ramp: GRAIN,
  });
  for (const side of [-1, 1]) {
    const x = X + side * (4 + 9 * t),
      y = Y - 12 + 9 * t;
    body.tube(
      [
        [x - side * 3, y + 3],
        [x + side * 3, y - 4 + t * 3],
        [x + side * 9, y - 5 + t * 8],
      ],
      [1, 3 - t * 1.4, 0.5],
      LEAF,
      { edge: INK },
    );
  }
  for (const [dx, dy] of [
    [-6, -3],
    [0, -7],
    [6, -4],
  ])
    body.tube(
      [
        [X + dx * (0.6 + t), Y - 32 + dy + t * t * 28],
        [X + dx * (1 + t) + 1.5, Y - 36 + dy + t * t * 29],
      ],
      [1, 0.5],
      SILK,
    );
  return { ground: shadow(blank(), X, Y, 9 * (1 - t)), body };
}

function whole({ ground, body, glow }: Pose): Pose {
  return { ground, body: body!.add(glow!) };
}

function spark(frame: number): Pose {
  const glow = blank(),
    [x, y] = [X + 2, Y - 19];
  if (frame === 0) star(star(glow, x, y, 11, SIGNS.flash, 4), x, y, 5, SIGNS.spark, 2);
  else
    for (const turn of around(8)) {
      const [dx, dy] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
      glow.rect(x + dx * 11, y + dy * 11, 2, 2, SIGNS.flash);
    }
  return { glow };
}

export default {
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film(
      cycle(4, (turn) => corn({ late: turn, stretch: 1 + wave(turn) * 0.025 })),
      { ticks: 6, loop: true },
    ),
    walk: film(
      cycle(4, (step) =>
        corn({ step, late: step + 0.35, up: Math.abs(wave(step)) * 1.6, lean: 1 + Math.cos(step * Math.PI * 4) * 0.6 }),
      ),
      { ticks: 3, loop: true },
    ),
    /** It fills its cheeks, holds, fires on frame 3 and the kick throws it back. */
    shoot: film(
      [
        crouch(0.6, { lean: 1 }),
        corn({ puffed: 0.6, lean: -1.5, arms: 0.4, eyes: SIGNS.spark }),
        corn({ puffed: 1, lean: -3, arms: 0.8, stretch: 1.04, eyes: SIGNS.spark }),
        corn({ mouth: 1, fire: true, lean: 5, arms: -1, stretch: 0.94, eyes: SIGNS.spark }),
        corn({ mouth: 0.6, lean: -3.5, arms: 0.3, late: 0.3 }),
        corn({ lean: -1, late: 0.6 }),
      ],
      { ticks: [2, 3, 7, 2, 3, 4], impact: 3 },
    ),
    /** On its way to the heart: bent forward, with its arms up and its mouth open. */
    loose: film(
      cycle(4, (step) =>
        corn({
          step,
          late: step + 0.35,
          up: Math.abs(wave(step)) * 2,
          lean: 4,
          arms: 0.75 + wave(step) * 0.15,
          mouth: 0.7,
        }),
      ),
      { ticks: 3, loop: true },
    ),
    /** Its head goes back with its mouth wide open and falls on what it bites, where the clip ends. */
    gnaw: film(
      [
        crouch(0.5, { lean: 2, mouth: 0.6 }),
        corn({ lean: -4, arms: 1, mouth: 1, stretch: 1.05, eyes: SIGNS.spark }),
        corn({ lean: 6, arms: -0.4, mouth: 1, stretch: 0.88, eyes: SIGNS.spark }),
        corn({ lean: 7, arms: -0.6, stretch: 0.8, eyes: SIGNS.spark }),
      ],
      { ticks: [2, 8, 2, 3], impact: 3 },
    ),
    birth: film(
      [
        rising(30, { arms: 1, eyes: null }),
        rising(17, { arms: 1, eyes: null, stretch: 1.1 }),
        rising(5, { arms: 0.7, stretch: 1.12 }),
        crouch(1, { mouth: 0.8, arms: -0.4 }),
        corn({ mouth: 1, arms: 0.9, up: 1, stretch: 1.06, late: 0.25 }),
        corn({ late: 0.6 }),
      ],
      { ticks: [3, 2, 2, 3, 4, 3] },
    ),
    /** Goes over whatever it is doing. */
    hurt: film([0, 1].map(spark), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-8, 13, 11],
        [7, 8, 10],
        [0, 24, 16],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        { ...whole(corn({ lean: -4, arms: 0.8 })), body: flashed(whole(corn({ lean: -4, arms: 0.8 })).body!) },
        whole(corn({ lean: -5, arms: 1, mouth: 1, stretch: 0.86, eyes: null })),
        pieces(0.2),
        pieces(0.5),
        pieces(0.85),
      ],
      { ticks: [2, 2, 2, 3, 4] },
    ),
  },
} satisfies EntityDrawing;
