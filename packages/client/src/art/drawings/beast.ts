import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { noise } from '../pixels.ts';
import { INK, RAMPS, type Ramp } from '../palette.ts';
import { PETALS, around, blossom, burst, wave } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The head of the beast, looking ahead and with one big eye for whoever lives on its back. It is one single picture: its
// jaw and its eye are others that move over it, so its many gestures cost next to nothing to download.

const SIZE = { width: 216, height: 176 };
/** Where its neck comes out of the shell. */
const [X, Y] = [44, 82];
const {
  hide: HIDE,
  shell: SHELL,
  grass: GRASS,
  straw: IRIS,
  maw: MAW,
  linen: LINEN,
  heart: PINK,
  corn: GRAIN,
  fire: FIRE,
} = RAMPS;
const { chili: CHILI, pumpkin: PUMPKIN } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

const EYE = { x: X + 62, y: Y + 3 };
/** Its mouth, for what is thrown into it. */
const LIPS = { x: X + 98, y: Y + 22 };
/** What it breathes through. */
const NOSE = { x: X + 107, y: Y - 9 };

/** Spots and folds: the skin of something very old. */
function weathered(on: Sketch): Sketch {
  return on.repaint((color, x, y) => {
    const step = HIDE.findIndex((one) => one === color);
    if (step < 1) return color;
    const grain = noise(x, y, 9) * 0.7 + noise(x, y, 3) * 0.3;
    return HIDE[Math.max(1, Math.min(HIDE.length - 1, step + (grain > 0.66 ? 1 : grain < 0.32 ? -1 : 0)))];
  });
}

function head(): Sketch {
  const on = blank();
  const at = (dx: number, dy: number): [number, number] => [X - 14 + dx, Y + dy];
  on.ball(X, Y, 42, 38, HIDE.slice(0, 5), { bias: -0.15 });
  for (const i of [0, 1, 2])
    on.tube([at(20 + i * 9, i * 3 - 35), at(30 + i * 9, 0), at(20 + i * 9, 36 - i * 3)], [1, 1], [HIDE[0]]);
  on.ball(...at(66, -2), 42, 38, HIDE, { edge: INK, bias: -0.08 });
  on.ball(...at(99, 4), 31, 23, HIDE);
  on.ball(...at(62, -31), 13, 9, HIDE, { edge: INK });
  // The shell covers the rest of its neck.
  on.repaint((color, x) => (x < X - 24 ? null : color));
  weathered(on);
  // Its lip, its beak and what it breathes through.
  on.tube([at(128, 9), at(112, 23), at(92, 21), at(78, 25)], [1, 0.8], [INK]);
  on.tube([at(126, 6), at(111, 20), at(94, 18)], [0.7, 0.5], [HIDE[4]]);
  on.ball(...at(118, -6), 3.2, 2, [INK], { turn: 0.06 }).ball(...at(112, -13), 2.4, 1.5, [HIDE[0]], { turn: 0.06 });
  // The lid, closed: its eye is painted over it.
  on.ball(EYE.x, EYE.y, 15, 12.5, HIDE.slice(1, 5), { edge: HIDE[0] });
  on.tube(
    [
      [EYE.x - 11, EYE.y + 1],
      [EYE.x, EYE.y + 9],
      [EYE.x + 11, EYE.y + 1],
    ],
    [0.9, 0.9],
    [INK],
  );
  // Horns that were branches.
  on.tube([at(46, -30), at(30, -50), at(8, -54)], [7, 1.4], SHELL.slice(1), { edge: INK });
  on.tube([at(58, 30), at(44, 50), at(20, 58)], [7, 1.4], SHELL.slice(1), { edge: INK });
  // Moss with flowers, between one and the other.
  for (let i = 0; i < 30; i++) {
    const far = (i * 0.618) % 1,
      down = (i * 0.414) % 1;
    const size = 3.4 + ((i * 0.77) % 1) * 3;
    on.ball(
      ...at(16 + far * 56, -36 - Math.sin(far * 3) * 5 + down * 22 * (1 - far * 0.5)),
      size,
      size * 0.75,
      i % 3 ? GRASS.slice(0, 4) : GRASS.slice(1),
      i % 3 === 0 ? { edge: GRASS[0] } : {},
    );
  }
  for (const [i, [dx, dy]] of [
    [22, -32],
    [37, -36],
    [49, -28],
    [30, -20],
    [60, -34],
  ].entries()) {
    const [x, y] = at(dx, dy);
    const petal = [GRAIN[3], LINEN[4], RAMPS.locustWing[2]][i % 3];
    on.rect(x - 1, y, 3, 1, petal)
      .rect(x, y - 1, 1, 3, petal)
      .dot(x, y, RAMPS.silk[1]);
  }
  return on;
}

/** What is under its lip: the mouth, dark inside, and the chin with its beard. */
function chin(): Sketch {
  const on = blank();
  on.ball(LIPS.x - 12, LIPS.y - 9, 25, 17, [MAW[0]]).ball(LIPS.x - 13, LIPS.y + 2, 17, 5, PINK.slice(1, 3));
  on.ball(LIPS.x - 14, LIPS.y + 4, 24, 7.5, HIDE.slice(0, 5), { edge: INK });
  weathered(on);
  for (let i = 0; i < 9; i++) {
    const x = LIPS.x - 32 + i * 4.3,
      long = 5 + ((i * 7) % 5);
    on.tube(
      [
        [x, LIPS.y + 8 - Math.abs(i - 4) * 0.7],
        [x - 0.5, LIPS.y + 8 + long * 0.6],
        [x - 2, LIPS.y + 9 + long],
      ],
      [2.2, 0.7],
      i % 2 ? GRASS.slice(0, 4) : GRASS.slice(1),
      { edge: GRASS[0] },
    );
  }
  return on.contour(INK);
}

interface Look {
  /** Where its eye looks, from -1 to 1 on each axis. */
  look?: readonly [number, number];
  /** How much of its eye the lid covers, from 0 to 1. */
  lid?: number;
  /** How much of it its cheek covers from below, from 0 to 1: it is pleased. */
  smile?: number;
}
function eye({ look = [0.5, 0], lid = 0.25, smile = 0 }: Look): Sketch {
  const on = blank();
  if (lid >= 1) return on;
  const { x, y } = EYE;
  on.ball(x, y + 0.5, 11, 9.5, [INK]).ball(x, y + 0.5, 9.6, 8.2, IRIS, { bias: 0.15 });
  const [px, py] = [x + look[0] * 4.5, y + 0.5 + look[1] * 2.5];
  on.ball(px, py, 3.2, 5.8, [INK]).ball(px - 3.4, py - 3.2, 1.9, 1.5, [LINEN[4]]);
  // The lid comes down over it, and keeps its line below.
  const edge = Math.floor(y - 9 + lid * 18);
  on.repaint((color, _, row) => (row < edge ? null : row === edge ? INK : color));
  if (smile <= 0) return on;
  // Its cheek comes up round, higher in the middle.
  return on.repaint((color, column, row) => {
    const cheek = Math.floor(y + 10 - smile * 13 + ((column - x) / 11) ** 2 * 6);
    return row > cheek ? null : row === cheek ? INK : color;
  });
}

// Its contour goes with it, and not around what shines: with fire over it, each frame would be another picture.
export const HEAD = head().contour(INK);
const CHIN = chin();

interface Pose extends Look {
  dx?: number;
  dy?: number;
  /** Pixels that its mouth is open. */
  open?: number;
  /** What jumps out of its mouth, from 0 to 1, and of what it is. */
  crumbs?: number;
  meal?: Ramp;
  /** How far the fire gets out of its mouth, from 0 to 1. */
  fire?: number;
  /** Sparks that it leaves behind when it breathes, from 0 to 1 on their way. */
  sparks?: number;
}

/** What it breathes after a chilli: thin at its lips and wide where it ends, darker outside. */
function breath(on: Sketch, x: number, y: number, fire: number): Sketch {
  FIRE.forEach((color, step) => {
    const thin = 1 - step * 0.25,
      long = 50 * fire * (1 - step * 0.17);
    for (let far = 0; far <= long; far += 3) {
      const size = (3 + far * 0.2) * thin;
      on.ball(x + far, y - far * 0.1 + wave(far / 26 - fire * 2.3) * far * 0.05, size, size * 0.8, [color]);
    }
  });
  return on;
}

/** What shines of its head: its eye, and the fire of a chilli. */
function shine(pose: Pose): Sketch {
  const { dx = 0, dy = 0, fire = 0, sparks } = pose;
  const on = moved(eye(pose), pose);
  if (fire > 0) breath(on, LIPS.x + dx - 2, LIPS.y + dy + 1, fire);
  if (sparks !== undefined)
    for (const [i, late] of [0, 0.34, 0.67].entries()) {
      const t = (sparks + late) % 1;
      const size = 3.2 * (1 - t);
      on.ball(NOSE.x + dx + 6 - t * 50, NOSE.y + dy - 6 - t * 17 + wave(t + late) * 3, size, size, [FIRE[2 - (i % 2)]]);
    }
  return on;
}
const moved = (sketch: Sketch, { dx = 0, dy = 0 }: Pose, down = 0): Sketch =>
  blank().add(sketch, Math.round(dx - down * 0.3), Math.round(dy + down));

function clip(poses: readonly Pose[], times: Omit<ClipDrawing, 'legs' | 'body' | 'glow'>): ClipDrawing {
  return {
    ...times,
    outline: false,
    legs: poses.map((pose) => {
      const jaw = moved(CHIN, pose, (pose.open ?? 0) * 1.4 - 6);
      if (pose.crumbs === undefined) return jaw;
      const { dx = 0, dy = 0, crumbs, meal = GRAIN } = pose;
      return burst(jaw, LIPS.x + dx, LIPS.y + dy, crumbs, {
        angles: around(9, 0.06),
        reach: 24,
        fall: 16,
        rise: 4,
        size: 3,
        ramp: meal.slice(1),
      });
    }),
    body: poses.map((pose) => moved(HEAD, pose)),
    glow: poses.map(shine),
  };
}

/** The flowers of its moss, which open when it is content. They go over its head wherever it is. */
function crown(open: number): Sketch {
  const on = blank();
  for (const [i, [dx, dy]] of [
    [8, -33],
    [16, -25],
    [24, -38],
    [33, -29],
    [41, -37],
    [42, -22],
    [51, -33],
    [59, -27],
    [27, -17],
  ].entries()) {
    const grown = Math.min(1.15, open * 1.5 - (i % 3) * 0.2);
    if (grown > 0) blossom(on, X + dx, Y + dy, grown, [PETALS.white, PETALS.pink, PETALS.gold][i % 3]);
  }
  return on.contour(GRASS[0]);
}

const cycle = (count: number, pose: (turn: number, frame: number) => Pose): Pose[] =>
  Array.from({ length: count }, (_, i) => pose(i / count, i));
/** Its eye closes for a moment, once in each turn. */
const blinking = (frame: number, when: number, otherwise: number): number =>
  frame === when ? 1 : frame === when + 1 ? 0.6 : otherwise;

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: clip(
      cycle(10, (turn, i) => ({ dy: wave(turn) * 1.6, lid: blinking(i, 6, 0.3), look: [i < 3 ? -0.6 : 0.5, 0] })),
      { ticks: [14, 9, 9, 9, 9, 9, 3, 3, 9, 9], loop: true },
    ),
    /** Beside the village: it sleeps, and opens its eye a little now and then to see how it goes. */
    doze: clip(
      cycle(10, (turn, i) => ({ dy: wave(turn) * 1.6, lid: [1, 1, 1, 1, 1, 1, 1, 0.8, 0.6, 0.8][i], look: [0.5, 0] })),
      { ticks: [14, 9, 9, 9, 9, 9, 9, 3, 12, 4], loop: true },
    ),
    /** The clips of its steps last two of them: one with each pair of legs. */
    walk: clip(
      cycle(12, (turn, i) => ({ dx: wave(turn * 2) * 3, dy: wave(turn) * 4, lid: blinking(i, 7, 0.25) })),
      { ticks: 5, loop: true },
    ),
    trot: clip(
      cycle(12, (turn) => ({ dx: wave(turn * 2) * 5 + 2, dy: wave(turn) * 6 - 2, lid: 0.12, look: [1, 0], open: 3 })),
      { ticks: 4, loop: true },
    ),
    /** Content: it sways from side to side with its steps, with its eye half shut and a smile. */
    content: clip(
      cycle(12, (turn, i) => ({
        dx: wave(turn * 2) * 3 + 1,
        dy: wave(turn) * 6 - 2,
        lid: blinking(i, 8, 0.3),
        smile: 0.5,
        look: [0.4, -0.2],
        open: 1 + Math.max(0, wave(turn * 2)) * 2,
      })),
      { ticks: 5, loop: true },
    ),
    /** In a hurry: it stretches its neck, breathes sparks and looks at nothing but the road. */
    run: clip(
      cycle(12, (turn, i) => ({
        dx: wave(turn * 2) * 6 + 6,
        dy: wave(turn) * 8 - 4,
        lid: 0,
        look: [1, 0],
        open: [6, 8, 9, 8, 6, 4, 6, 8, 9, 8, 6, 4][i],
        sparks: turn,
      })),
      { ticks: 3, loop: true },
    ),
    /** It looks back at whoever has the food, and opens its mouth. */
    hungry: clip(
      cycle(12, (turn, i) => ({
        dx: wave(turn) * 2 - 1,
        dy: 5 + wave(turn) * 3,
        look: [-1, i % 6 < 3 ? -0.3 : 0.3],
        lid: blinking(i, 10, 0.34),
        open: [0, 2, 6, 9, 9, 6, 2, 0, 0, 0, 0, 0][i],
      })),
      { ticks: 5, loop: true },
    ),
    /** At the pass by day: it breathes slowly, looks through the gate and back at whoever is on it. */
    wait: clip(
      cycle(12, (turn, i) => ({
        dx: wave(turn) * 1.5,
        dy: 2 + wave(turn) * 2.4,
        look: [i < 5 ? 0.9 : i < 9 ? -0.7 : 0.3, i < 5 ? -0.2 : 0.1],
        lid: i === 5 || i === 9 ? 1 : 0.32,
        smile: 0.2,
      })),
      { ticks: [10, 10, 10, 10, 10, 3, 10, 10, 10, 3, 10, 10], loop: true },
    ),
    /** The last night: its head low and still, its eye wide open and going from one side to the other. */
    brace: clip(
      cycle(10, (turn, i) => ({
        dx: -7 + wave(turn) * 1.2,
        dy: 9 + wave(turn * 2) * 1.2,
        look: [
          [0.9, 0.9, 0.9, -0.2, -1, -1, -1, -0.2, 0.6, 0.9][i],
          [-0.3, -0.3, 0, 0.4, 0.4, 0.2, -0.4, -0.5, -0.4, -0.3][i],
        ],
        lid: blinking(i, 7, 0.08),
        open: i % 5 < 2 ? 2 : 0,
      })),
      { ticks: [9, 9, 9, 4, 9, 9, 9, 3, 4, 9], loop: true },
    ),
    /** It stops: its head goes on for a moment, comes back up and calls, and it lets the air out. */
    halt: clip(
      [
        { dx: 8, dy: 6, lid: 0.2, look: [1, 0], open: 2 },
        { dx: 11, dy: 10, lid: 0.5, look: [1, 0.3], open: 3 },
        { dx: 3, dy: 3, lid: 0.3, look: [1, 0], open: 1 },
        { dx: -4, dy: -7, lid: 0.7, look: [0.5, -1], open: 5 },
        { dx: -2, dy: -13, lid: 1, open: 15 },
        { dx: 1, dy: -14, lid: 1, open: 17 },
        { dx: -1, dy: -13, lid: 1, open: 15 },
        { dx: 1, dy: -8, lid: 0.8, look: [1, 0], open: 7 },
        { dx: 1, dy: 0, lid: 0.4, look: [1, 0], open: 2 },
      ],
      { ticks: [4, 6, 4, 4, 9, 9, 9, 5, 7] },
    ),
    /** Without strength: its head hangs, and it only opens its eye now and then. */
    stop: clip(
      cycle(10, (turn, i) => ({
        dx: -5,
        dy: 13 + wave(turn) * 2,
        look: [-1, 0.2],
        lid: [0.55, 0.55, 0.5, 0.55, 0.7, 1, 1, 1, 0.8, 0.6][i],
        open: 3 + wave(turn) * 2,
      })),
      { ticks: 8, loop: true },
    ),
    arrive: clip(
      cycle(8, (turn, i) => ({
        dx: wave(turn) * 3,
        dy: -5 - Math.abs(wave(turn)) * 6,
        lid: i < 5 ? 1 : 0.1,
        look: [-0.8, 0],
        open: 5 + Math.abs(wave(turn)) * 8,
      })),
      { ticks: 4, loop: true },
    ),
    die: clip(
      [
        { dx: -4, dy: -6, lid: 0, look: [-1, 0], open: 13 },
        { dx: -7, dy: -3, lid: 0, look: [-1, 0], open: 14 },
        { dx: -9, dy: 3, lid: 0.35, look: [-1, 0.4], open: 10 },
        { dx: -11, dy: 10, lid: 0.55, look: [-1, 0.6], open: 8 },
        { dx: -13, dy: 17, lid: 0.75, look: [-0.8, 0.6], open: 7 },
        { dx: -14, dy: 21, lid: 0.85, look: [-0.8, 0.6], open: 6 },
        { dx: -14, dy: 20, lid: 1, open: 5 },
        { dx: -14, dy: 21, lid: 1, open: 5 },
      ],
      { ticks: [3, 5, 6, 6, 6, 14, 4, 10] },
    ),
    /** What they throw to it takes 13 ticks to get to its mouth, which is when it shuts. */
    eat: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 },
        { dx: 2, dy: -5, lid: 0, look: [0, 0.6], open: 15 },
        { dx: 5, dy: 2, lid: 1, open: 0, crumbs: 0.15 },
        { dx: 3, dy: 1, lid: 1, open: 4, crumbs: 0.45 },
        { dx: 3, dy: 3, lid: 1, open: 0, crumbs: 0.7 },
        { dx: 2, dy: 1, lid: 1, open: 4, crumbs: 0.95 },
        { dx: 1, dy: 2, lid: 0.8, open: 0 },
      ],
      { ticks: [4, 9, 4, 4, 4, 4, 5] },
    ),
    /** Two bites, it finds out what it was, and breathes it out. */
    eatChili: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 },
        { dx: 2, dy: -5, lid: 0, look: [0, 0.6], open: 15 },
        { dx: 5, dy: 2, lid: 1, crumbs: 0.15, meal: CHILI },
        { dx: 3, dy: 1, lid: 0.6, open: 3, crumbs: 0.55, meal: CHILI },
        { dx: -3, dy: -4, lid: 0, look: [-0.2, -1] },
        { dx: -6, dy: -7, lid: 0, look: [0.2, -1], open: 2 },
        { dx: 7, dy: -5, lid: 1, open: 14, fire: 0.4 },
        { dx: 9, dy: -4, lid: 1, open: 16, fire: 1 },
        { dx: 8, dy: -5, lid: 0.8, open: 15, fire: 0.95 },
        { dx: 6, dy: -3, lid: 0.4, look: [1, 0], open: 11, fire: 0.35 },
        { dx: 5, dy: -4, lid: 0, look: [1, 0], open: 5, sparks: 0.2 },
      ],
      { ticks: [4, 9, 3, 4, 5, 6, 2, 4, 4, 3, 4] },
    ),
    /** It chews it slowly, with its eye shut, and lifts its head when it goes down. */
    eatPumpkin: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 9 },
        { dx: 2, dy: -6, lid: 0, look: [0, 0.6], open: 18 },
        { dx: 4, dy: 5, lid: 1, crumbs: 0.12, meal: PUMPKIN },
        { dx: 3, dy: 2, lid: 1, open: 7, crumbs: 0.4, meal: PUMPKIN },
        { dx: 0, dy: 5, lid: 1, open: 1, crumbs: 0.65, meal: PUMPKIN },
        { dx: 3, dy: 3, lid: 1, open: 7, crumbs: 0.9, meal: PUMPKIN },
        { dx: 1, dy: 6, lid: 1 },
        { dx: 0, dy: -4, lid: 1 },
        { dx: 1, dy: -9, lid: 1, open: 2 },
        { dx: 1, dy: -4, lid: 0.5, look: [-1, 0] },
      ],
      { ticks: [4, 9, 5, 6, 6, 6, 6, 4, 11, 5] },
    ),
    /** It chews, stops, and it gets to its eye: it bawls twice with its mouth open, sniffs and shakes it off. Its tears are apart. */
    eatOnion: clip(
      [
        { dx: 1, dy: -2, lid: 0, look: [-0.6, 0.3], open: 7 },
        { dx: 2, dy: -5, lid: 0, look: [0, 0.6], open: 15 },
        { dx: 5, dy: 2, lid: 1, crumbs: 0.15, meal: LINEN },
        { dx: 3, dy: 1, lid: 0.6, open: 3, crumbs: 0.55, meal: LINEN },
        { dx: 2, dy: 0, lid: 0, look: [-1, 0.2] },
        { dx: 0, dy: 3, lid: 0.5, look: [-1, 0.6], open: 2, smile: 0.4 },
        { dx: -4, dy: -8, lid: 1, open: 15 },
        { dx: -3, dy: -10, lid: 1, open: 19 },
        { dx: -4, dy: -7, lid: 1, open: 13 },
        { dx: 3, dy: 5, lid: 0.6, look: [-1, 0.6], open: 4, smile: 0.4 },
        { dx: -4, dy: -9, lid: 1, open: 18 },
        { dx: -3, dy: -7, lid: 1, open: 14 },
        { dx: 4, dy: 7, lid: 0.7, look: [-1, 0.4], open: 1 },
        { dx: 0, dy: -1, lid: 0.4, look: [-1, 0] },
      ],
      { ticks: [4, 9, 4, 5, 7, 5, 5, 7, 4, 4, 7, 5, 6, 6] },
    ),
    pain: clip(
      [
        { dx: -9, dy: -5, lid: 1, open: 13 },
        { dx: -4, dy: -7, lid: 1, open: 15 },
        { dx: -8, dy: -4, lid: 0.9, open: 12 },
        { dx: -3, dy: -2, lid: 0.5, look: [-1, 0], open: 7 },
        { dx: -2, dy: 0, lid: 0.4, look: [-1, 0], open: 3 },
      ],
      { ticks: [3, 3, 3, 4, 4] },
    ),
    /** It likes how it is looked after: it shuts its eye, lifts its head and rocks it. */
    pleased: clip(
      [
        { dx: 1, dy: 3, lid: 0.3, smile: 0.4, look: [-0.8, 0] },
        { dx: 3, dy: -6, lid: 1, open: 4 },
        { dx: 6, dy: -10, lid: 1, open: 8 },
        { dx: 1, dy: -8, lid: 1, open: 6 },
        { dx: -4, dy: -10, lid: 1, open: 8 },
        { dx: 1, dy: -8, lid: 1, open: 6 },
        { dx: 5, dy: -9, lid: 1, open: 7 },
        { dx: 2, dy: -3, lid: 0.3, smile: 0.6, look: [-0.8, 0], open: 2 },
      ],
      { ticks: [4, 3, 7, 4, 7, 4, 6, 5] },
    ),
    /** It is no longer content: it lets its breath go, looks back at whoever forgot about it and goes on. */
    sigh: clip(
      [
        { dx: 1, dy: -4, lid: 0.2, look: [0.2, -0.4] },
        { dx: 0, dy: -5, lid: 0.45, look: [0, 0] },
        { dx: 3, dy: 5, lid: 0.8, look: [0, 0.6], open: 5 },
        { dx: 2, dy: 9, lid: 0.7, look: [-0.6, 0.6], open: 3 },
        { dx: -2, dy: 7, lid: 0.4, look: [-1, 0.2] },
        { dx: -1, dy: 4, lid: 0.35, look: [-1, 0] },
      ],
      { ticks: [4, 7, 5, 8, 14, 5] },
    ),
    /** Over any of the others, from the first bud to all of them open. */
    crown: {
      ticks: 3,
      outline: false,
      body: [0.3, 0.55, 0.8, 1.1, 1].map(crown),
    },
    /** It has eaten and sets off again: it lifts its head and says so. */
    go: clip(
      [
        { dx: 0, dy: 4, lid: 0, look: [0.6, 0], open: 0 },
        { dx: 4, dy: -5, lid: 0, look: [1, 0], open: 9 },
        { dx: 6, dy: -9, lid: 0.5, look: [1, 0], open: 15 },
        { dx: 5, dy: -8, lid: 0.5, look: [1, 0], open: 13 },
        { dx: 2, dy: -3, lid: 0.2, look: [1, 0], open: 4 },
      ],
      { ticks: [4, 3, 6, 6, 4] },
    ),
  },
} satisfies EntityDrawing;
