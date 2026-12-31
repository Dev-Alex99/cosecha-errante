import type { ClipDrawing, EntityDrawing, PackName } from './drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from './palette.ts';
import { around, burst, cycle, film, flashed, shadow, star, type Pose } from './parts.ts';
import { X as OWN_X, Y as OWN_Y, type Growing } from './plants.ts';
import { Sketch, mix } from './sketch.ts';

// How a plant comes out of its plot, whichever it is: it stands up on its roots, pushes, takes a breath and bursts out.
// What each one is made of is in its own file, drawings/waking-<crop>.ts.

const SIZE = { width: 136, height: 132 };
/** Where it stands. */
export const [X, Y] = [68, 88];
const { soil: SOIL, root: ROOT } = RAMPS;
export const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

export interface Waker {
  /** The plant as it is when it is ripe, on the canvas of plants.ts. */
  ripe: (how: Growing) => Required<Pose>;
  /** If it does not travel with the rest: those that not every game carries have their own. */
  pack?: PackName;
  /** What it is made of, for the pieces that fly. */
  ramp: Ramp;
  /** Half of what it takes on the ground. */
  wide: number;
  /** How tall it is. */
  tall: number;
  /**
   * What it lets out, which no other does, over what is drawn. `force` goes from 0 to 1 and `turn`, from 0 to 1, comes
   * back to where it starts.
   */
  breath: (pose: Required<Pose>, force: number, turn: number) => void;
  /** Its fruit in the dial, from the middle. `eyes`: 0 is asleep, 1 half awake and 2 wide open. */
  face: (body: Sketch, x: number, y: number) => void;
}

/** The soil that it breaks: a mound with an open mouth, and what jumps out of it. */
function mound(on: Sketch, wide: number, high: number, frame: number): Sketch {
  on.ball(X, Y - 1, wide, high, SOIL.slice(0, 4), { bias: -0.1 });
  on.ball(X, Y - high * 0.5, wide * 0.62, high * 0.42, [SOIL[0]]);
  around(7, 0.03).forEach((turn, i) => {
    const [dx, dy] = [Math.cos(turn * Math.PI * 2) * wide, Math.sin(turn * Math.PI * 2) * high];
    const jump = (i + frame) % 3 === 0 ? 3 : 0;
    on.ball(X + dx, Y - 2 + dy * 0.7 - jump, 2.1 - (i % 2) * 0.5, 1.7, SOIL.slice(1, 4), { edge: INK });
  });
  return on;
}

/** Two roots that come out at its sides, bend and push the ground. `push`: 0 is lying down, 1 is all its strength. */
function arms(on: Sketch, wide: number, push: number, shake: number): Sketch {
  for (const side of [-1, 1]) {
    const hand = { x: X + side * (wide + 5 + push * 2), y: Y + 1 + (side < 0 ? -1 : 0) };
    const elbow = { x: X + side * (wide + 2) + shake * 0.6, y: Y - 7 - push * 11 };
    on.tube(
      [
        [X + side * wide * 0.35, Y - 3 - push * 4],
        [elbow.x, elbow.y],
        [hand.x, hand.y - 1],
      ],
      [2.6, 2.1, 1.5],
      side < 0 ? ROOT.slice(0, 3) : ROOT,
      { edge: INK },
    );
    // Its fingers hold on to the ground.
    for (const reach of [-2.5, 0.5, 3.5])
      on.tube(
        [
          [hand.x, hand.y - 1],
          [hand.x + side * reach, hand.y + 1.4 - Math.abs(reach) * 0.15],
        ],
        [1, 0.6],
        ROOT.slice(1),
      );
  }
  return on;
}

const placed = (sketch: Sketch): Sketch => blank().add(sketch, X - OWN_X, Y - OWN_Y);

/** What goes up into the air or, with `t` going down, back to the hole. */
const clods = (on: Sketch, t: number, reach: number, size: number): Sketch =>
  burst(on, X, Y - 3, t, {
    angles: [0.52, 0.6, 0.67, 0.75, 0.82, 0.9, 0.98],
    reach,
    flat: 0.9,
    fall: reach * 0.55,
    size,
    ramp: SOIL.slice(0, 4),
  });

export function waker({ ripe, pack = 'waking', ramp, wide, tall, breath, face }: Waker): EntityDrawing {
  /** One moment of it. `up`: pixels that it is out of its place. */
  function pose(how: Growing & { push: number; force: number; turn: number; frame: number }): Required<Pose> {
    const { push, force, turn, frame, up = 0 } = how;
    const plant = ripe({ ...how, up: Math.max(0.5, up) });
    const body = blank();
    if (push > 0) arms(body, wide, push, how.lean ?? 0);
    body.add(placed(plant.body), 0, 0, { edge: INK });
    mound(body, wide + 1, 4 + push * 1.5, frame);
    // It comes out of the hole, and not from behind it.
    body.add(placed(plant.body).repaint((color, _, y) => (y > Y - 3 - up * 0.4 ? null : color)));
    const all = { ground: shadow(blank(), X, Y, wide + 5), body, glow: placed(plant.glow) };
    breath(all, force, turn);
    return all;
  }

  const rises = cycle(4, (turn, frame) => {
    const side = [-1, 0.6, 1, -0.6][frame];
    const { ground, body, glow } = pose({
      lean: side * 3,
      eyes: 2,
      stretch: frame % 2 ? 1.1 : 1.02,
      up: 2,
      push: frame % 2 ? 0.4 : 0.25,
      force: 0.35,
      turn,
      frame,
    });
    return { ground, body: clods(body, 0.25 + turn * 0.6, 12, 1.6), glow };
  });
  const bursts = cycle(6, (turn, frame) => {
    const side = [-1, 1, -0.7, 1, -1, 0.7][frame];
    const { ground, body, glow } = pose({
      lean: side * 4.4,
      eyes: 3,
      stretch: frame % 2 ? 1.2 : 1.08,
      up: frame % 2 ? 8 : 6,
      push: frame % 2 ? 1 : 0.8,
      force: 1,
      turn,
      frame,
    });
    return {
      ground,
      body: clods(clods(body, 0.2 + turn * 0.7, 21, 2.3), 0.1 + ((turn + 0.5) % 1) * 0.8, 15, 1.7),
      glow,
    };
  });
  /** Everything goes in: it shrinks, its roots come closer, and what was in the air goes back to it. */
  const gathers = [0.2, 0.45, 0.7, 0.88, 1].map((t, frame): Pose => {
    const still = Math.min(1, t * 1.25);
    const { ground, body, glow } = pose({
      lean: 0,
      eyes: t < 0.6 ? 2 : 1,
      stretch: mix(1.05, 0.66, still),
      up: mix(6, 0.5, still),
      push: mix(0.8, 0.15, still),
      force: 0,
      turn: 0,
      frame,
    });
    if (frame < 4)
      around(9, frame * 0.05).forEach((turn, i) => {
        const far = (1 - t) * (30 + (i % 3) * 7) + wide + 4;
        const [cos, sin] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2) * 0.7];
        const [x, y] = [X + cos * far, Y - tall * 0.4 + sin * far];
        glow.tube(
          [
            [x, y],
            [x + cos * 7 * (1 - t * 0.5), y + sin * 7 * (1 - t * 0.5)],
          ],
          [0.8, 0.5],
          [ramp[ramp.length - 1]],
        );
      });
    return frame === 4 ? { ground, body: flashed(body), glow } : { ground, body, glow };
  });

  return {
    pack,
    size: SIZE,
    feet: { x: X, y: Y },
    outline: INK,
    clips: {
      rises: film(rises, { ticks: 2.5, loop: true }),
      bursts: film(bursts, { ticks: 1.5, loop: true }),
      // The blow is when it wakes up.
      gathers: film(gathers, { ticks: [4, 4, 5, 8, 1], impact: 4 }),
      wakes: wakes(ramp, tall),
      ring: film(
        [24, 42, 55, 63].map((far, i) => ({ ground: ring(far, [5, 5, 4, 2.4][i], ramp.slice(-3)) })),
        { ticks: WAKES.slice(0, 4) },
      ),
      face: film(
        [0, 1, 2].map((eyes) => faced(face, eyes)),
        { ticks: 1 },
      ),
    },
  };
}

/** Ticks of each moment of waking up. */
const WAKES = [2, 2, 3, 3, 3, 3];

/** What it does to the ground goes away from it, thinner. */
const ring = (far: number, thick: number, hot: Ramp): Sketch =>
  blank()
    .ball(X, Y, far, far * 0.6, [hot[1]])
    .repaint((color, x, y) => {
      const from = far - Math.hypot(x + 0.5 - X, (y + 0.5 - Y) / 0.6);
      return from > thick ? null : from > thick * 0.5 ? hot[0] : color;
    });

/** The ground opens and all that was held comes out: whoever has woken up stands in the middle of it. */
function wakes(ramp: Ramp, tall: number): ClipDrawing {
  const hot = ramp.slice(-3);
  const dust = (on: Sketch, t: number, size: number): Sketch =>
    burst(on, X, Y, t, { angles: around(14, 0.02), reach: 50, flat: 0.52, rise: 3, size, ramp: SOIL.slice(1) });
  const pieces = (on: Sketch, t: number): Sketch =>
    burst(on, X, Y - tall * 0.5, t, {
      angles: around(11, 0.045),
      reach: 44,
      flat: 0.95,
      rise: 14,
      fall: 30,
      size: 3.4,
      ramp,
    });
  /** The soil opens like the petals of a flower, and roots whip out of it. */
  const splash = (high: number, reach: number): Sketch => {
    const on = blank();
    const petal = (side: number, tall: number, thick: number, colors: Ramp): void =>
      void on.tube(
        [
          [X + side * 4, Y - 1],
          [X + side * reach * 0.45, Y - high * tall * 1.15],
          [X + side * reach, Y - high * tall],
        ],
        [thick, thick * 0.8, 0.7],
        colors,
        { edge: INK },
      );
    petal(-1.25, 0.5, 2.6, ROOT);
    petal(1.3, 0.6, 2.6, ROOT);
    petal(-0.35, 1, 5, SOIL);
    petal(0.4, 0.94, 5, SOIL);
    petal(-0.85, 0.7, 5, SOIL.slice(1));
    petal(0.9, 0.62, 5, SOIL.slice(1));
    return mound(on, 13, 5, 1);
  };
  const flare = (long: number, thick: number): Sketch =>
    star(
      star(blank(), X, Y - tall * 0.5, long, SIGNS.flash, thick),
      X,
      Y - tall * 0.5,
      long >> 1,
      SIGNS.spark,
      thick >> 1,
    );
  const embers = (t: number): Sketch =>
    burst(blank(), X, Y - tall * 0.5, t, { angles: around(12), reach: 48, rise: 18, fall: 8, size: 2, ramp: hot });
  const under = (rx: number): Sketch => shadow(blank(), X, Y, rx);
  const poses: Pose[] = [
    { ground: under(14), body: splash(22, 13), glow: flare(44, 9) },
    { ground: under(18), body: dust(pieces(splash(44, 26), 0.2), 0.25, 5), glow: flare(26, 5) },
    { ground: under(18), body: dust(pieces(splash(34, 34), 0.4), 0.45, 5), glow: embers(0.4) },
    {
      ground: under(15),
      body: dust(pieces(clods(blank(), 0.4, 40, 6), 0.58), 0.62, 5),
      glow: embers(0.58),
    },
    { ground: under(10), body: dust(pieces(clods(blank(), 0.6, 42, 6), 0.74), 0.76, 5), glow: embers(0.76) },
    { body: dust(clods(blank(), 0.8, 42, 6), 0.88, 5) },
  ];
  return film(poses, { ticks: WAKES });
}

/** What is seen of it in the middle of the dial, with its feet in the middle. */
function faced(face: Waker['face'], eyes: number): Pose {
  const body = blank(),
    glow = blank();
  face(body, X, Y);
  for (const side of [-1, 1]) {
    const x = side < 0 ? X - 3 : X + 1;
    if (eyes === 0) body.rect(x, Y + 1, 2, 1, INK);
    else {
      body.rect(x, Y - 1, 2, 3, INK);
      glow.rect(x, eyes === 1 ? Y + 1 : Y - 1, 2, eyes === 1 ? 1 : 3, SIGNS.plantEye);
      if (eyes === 2) body.rect(x, Y - 2, 2, 1, INK);
    }
  }
  return { body, glow };
}
