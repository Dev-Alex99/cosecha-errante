import { tear } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS, type Color } from '../palette.ts';
import { around, cycle, film, wave, type Pose } from '../parts.ts';
import { noise } from '../pixels.ts';
import { dice } from '../rock.ts';
import { Sketch, mix } from '../sketch.ts';

// What an onion leaves in the air where it breaks: a low mist, pale and with the ground under it, and tears that fall in it
// and bounce. What the awakened one cries is something else: a puddle, dark and with the line of what hurts.

const SIZE = { width: 124, height: 104 };
const [X, Y] = [62, 62];
/** Half of what each one takes, in pixels: `TEARS` and `SOB` in shared. */
const MIST = { rx: 52, ry: 34 },
  PUDDLE = { rx: 40, ry: 26 };
const { stream: WATER, ice: ICE, snow: SNOW } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/**
 * How much mist there is over a pixel, from 0: none under it. A flat bank that goes round, torn and longer than tall, and
 * some shreds in the middle, so that the ground and whoever is there are seen.
 */
function thick(x: number, y: number, turn: number, left: number): number {
  const d = Math.hypot((x + 0.5 - X) / MIST.rx, (y + 0.5 - Y) / MIST.ry);
  if (d > 1) return 0;
  const [slow, side] = [wave(turn) * 3, wave(turn + 0.25) * 2];
  const much =
    noise(x * 0.5 + 40 + slow, y * 1.5 + 40 + side, 9) * 0.65 + noise(x * 0.8 + 90 - slow, y * 2.1 + 70, 5) * 0.35;
  const bank = Math.exp(-(((d - 0.82) / 0.17) ** 2));
  return Math.max(0, much - (0.6 - bank * 0.34 + (1 - left) * 0.36));
}

/** Tears that fall there, each one in its time: it falls, breaks into three that jump, and leaves a ring. */
function rain(ground: Sketch, air: Sketch, turn: number, count: number): void {
  const { rx, ry } = MIST;
  for (let i = 0; i < count; i++) {
    const t = (turn + i * 0.38) % 1,
      a = i * 2.4,
      far = Math.sqrt((i + 0.5) / count) * 0.72;
    const [x, y] = [X + Math.cos(a) * rx * far, Y + Math.sin(a) * ry * far];
    if (t < 0.45) {
      tear(air, x, y - 34 * (1 - (t / 0.45) ** 1.5), 2.1);
      continue;
    }
    const after = (t - 0.45) / 0.55,
      wide = 2 + after * 6;
    // Only its line: under it, the ground.
    if (after < 0.85)
      for (let at = 0; at < 6.28; at += 0.18)
        ground.dot(x + Math.cos(at) * wide, y + Math.sin(at) * wide * 0.5, after < 0.45 ? WATER[3] : ICE[2]);
    if (after < 0.8)
      for (const side of [-1, 0, 1]) {
        const up = Math.sin((after / 0.8) * Math.PI) * (side === 0 ? 13 : 9),
          size = 1.7 - after * 0.8;
        air.ball(x + side * (2 + after * 9), y - up, size, size, [WATER[3]], { edge: WATER[1] });
      }
  }
}

/** `left`: how much of it there still is, from 0 to 1. */
function mist(turn: number, left = 1): Pose {
  const ground = blank(),
    body = blank(),
    glow = blank();
  for (let y = 0; y < SIZE.height; y++)
    for (let x = 0; x < SIZE.width; x++) {
      const much = thick(x, y, turn, left);
      if (much === 0) continue;
      // Lit from above, as everything else.
      const isTop = thick(x, y - 2, turn, left) === 0;
      body.dot(x, y, isTop || much > 0.24 ? SNOW[4] : much > 0.09 ? SNOW[3] : SNOW[2]);
    }
  // The mist is seen through, and the tears are not.
  rain(ground, glow, turn, Math.round(10 * left));
  return { ground, body, glow };
}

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

/** On the face of whoever is in the mist, from their feet: two streams that jump out of their eyes. */
function weeping(turn: number): Pose {
  const body = blank();
  for (const side of [-1, 1])
    for (const late of [0, 0.5]) {
      const t = (turn + late + (side > 0 ? 0.25 : 0)) % 1;
      tear(body, X + side * (3 + t * 8), Y - 13 - Math.sin(t * Math.PI) * 5 + t * 13, 1.7 - t * 0.6);
    }
  return { body };
}

export default {
  pack: 'onion',
  size: SIZE,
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
    threat: film(
      cycle(6, (turn) => puddle(turn)),
      { ticks: 3, loop: true, outline: false },
    ),
    bursts: film([0.05, 0.25, 0.45, 0.65, 0.82, 0.95].map(crown), { ticks: [1, 1, 2, 2, 2, 2], outline: false }),
    eyes: film(cycle(6, weeping), { ticks: 2, loop: true, outline: false }),
  },
} satisfies EntityDrawing;
