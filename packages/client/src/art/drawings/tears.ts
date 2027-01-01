import { tear } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { CLOUD, mist, veil } from '../mist.ts';
import { RAMPS, SIGNS, type Color } from '../palette.ts';
import { around, cycle, film, wave, type Pose } from '../parts.ts';
import { dice } from '../rock.ts';
import { Sketch, mix } from '../sketch.ts';

// What an onion leaves in the air where it breaks: a low mist (mist.ts). What the awakened one cries is something else: a puddle, dark and with the line of what hurts.

const { width, height, x: X, y: Y } = CLOUD;
/** Half of what it takes, in pixels: `SOB` in shared. */
const PUDDLE = { rx: 40, ry: 26 };
const { stream: WATER, ice: ICE } = RAMPS;
const blank = (): Sketch => new Sketch(width, height);

/** The line first, which says how far it hurts. Nothing pale is in it: it is seen as a hole, and not as a cloud. */
function puddle(turn: number, left = 1): Pose {
  const ground = blank(),
    body = blank();
  const { rx, ry } = PUDDLE;
  const layer = (less: number, color: Color): void => void body.ball(X, Y, rx - less, ry - less, [color]);
  layer(0, SIGNS.dangerEdge);
  layer(2, SIGNS.danger);
  layer(4.5, WATER[0]);
  body.ball(X + 1, Y + 1.5, (rx - 7) * left, (ry - 7) * left, [ICE[0]]);
  // It boils with what goes on falling.
  for (let i = 0; i < 7; i++) {
    const t = (turn + dice(i, 31)) % 1,
      a = i * 2.4,
      far = 0.15 + dice(i, 33) * 0.55;
    const [x, y] = [X + Math.cos(a) * rx * far, Y + Math.sin(a) * ry * far];
    body.ball(x, y, 1.5 + t * 5, 0.8 + t * 2.4, [WATER[1]]).ball(x, y, 0.6 + t * 5, 0.2 + t * 2.2, [ICE[0]]);
    const up = Math.sin(t * Math.PI);
    body.ball(x + wave(i * 0.3) * 6 * t, y - up * 9, 1.9 - t, 1.9 - t, [SIGNS.danger, SIGNS.dangerEdge]);
  }
  return { ground, body };
}

/** It bursts out crying: a crown of tears that gets as far as the blow, and falls. */
function crown(t: number): Pose {
  const body = blank();
  for (const [i, turn] of around(20).entries()) {
    const a = turn * Math.PI * 2,
      far = mix(8, PUDDLE.rx - 3, 1 - (1 - t) ** 2);
    const up = 14 - 10 * t + Math.sin(Math.min(1, t * 1.1) * Math.PI) * (12 + (i % 3) * 5);
    tear(body, X + Math.cos(a) * far, Y + Math.sin(a) * far - up * (1 - t * 0.7), 3.2 - t * 1.8);
  }
  return { body };
}

/** The same out of eyes as big as those of a boss: a fountain to each side, and what runs down between them. */
function flood(turn: number): Pose {
  const body = blank();
  for (const side of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const t = (turn + i / 5 + (side > 0 ? 0.1 : 0)) % 1;
      tear(body, X + side * (6 + t * 22), Y - 13 - Math.sin(t * Math.PI) * 12 + t * 30, 3.4 - t * 1.4);
    }
  return { body };
}
/** The last ones, that somebody big throws off with a shake of the head. */
function shaken(t: number): Pose {
  const body = blank();
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const far = (0.45 + dice(i, side > 0 ? 41 : 43) * 0.55) * (1 - (1 - t) ** 2);
      const up = (i - 2.5) * 5 * t - Math.sin(t * Math.PI) * 6 + t * t * 16;
      tear(body, X + side * (8 + far * 46), Y + up, 3 - t * 1.8);
    }
  return { body };
}
/** On the face of whoever is in the mist, from their feet: two streams that jump out of their eyes. */
function weeping(turn: number): Pose {
  const body = blank();
  for (const side of [-1, 1])
    for (const late of [0, 0.33, 0.66]) {
      const t = (turn + late + (side > 0 ? 0.25 : 0)) % 1;
      tear(body, X + side * (3 + t * 10), Y - 13 - Math.sin(t * Math.PI) * 7 + t * 13, 2.3 - t * 0.8);
    }
  return { body };
}

export default {
  pack: 'onion',
  size: { width, height },
  feet: { x: X, y: Y },
  clips: {
    rain: film(
      cycle(8, (turn) => mist(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    /** It lifts, and its last moment is the last of its ticks. */
    lifts: film([mist(0.1, 0.85), mist(0.35, 0.65), mist(0.6, 0.45), mist(0.85, 0.25), mist(0.1, 0.1)], {
      ticks: [6, 6, 6, 6, 6],
      impact: 4,
      outline: false,
    }),
    veil: film(
      cycle(8, (turn) => veil(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    parts: film([veil(0.1, 0.85), veil(0.35, 0.65), veil(0.6, 0.45), veil(0.85, 0.25), veil(0.1, 0.1)], {
      ticks: [6, 6, 6, 6, 6],
      impact: 4,
      outline: false,
    }),
    threat: film(
      cycle(6, (turn) => puddle(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    bursts: film([0.05, 0.25, 0.45, 0.65, 0.82, 0.95].map(crown), { ticks: [1, 1, 2, 2, 2, 2], outline: false }),
    flood: film(cycle(5, flood), { ticks: 2, loop: true, outline: false }),
    shaken: film([0.08, 0.25, 0.45, 0.65, 0.82, 0.95].map(shaken), { ticks: [1, 1, 2, 2, 2, 3], outline: false }),
    eyes: film(cycle(6, weeping), { ticks: 2, loop: true, outline: false }),
  },
} satisfies EntityDrawing;
