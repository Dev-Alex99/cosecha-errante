import { tear } from './bulb.ts';
import { RAMPS } from './palette.ts';
import { wave, type Pose } from './parts.ts';
import { noise } from './pixels.ts';
import { Sketch } from './sketch.ts';

// The low mist that an onion leaves where it breaks, pale and with the ground under it, and the tears that fall in it and
// bounce. That of the workshop (drawings/soak.ts) is the same over a pool.

export const CLOUD = { width: 124, height: 104, x: 62, y: 62 } as const;
const { x: X, y: Y } = CLOUD;
/** Half of what it takes, in pixels: `TEARS` in shared. */
export const MIST = { rx: 52, ry: 34 };
const { stream: WATER, ice: ICE, snow: SNOW } = RAMPS;
const blank = (): Sketch => new Sketch(CLOUD.width, CLOUD.height);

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
function rain(ground: Sketch | null, air: Sketch | null, turn: number, count: number): void {
  const { rx, ry } = MIST;
  for (let i = 0; i < count; i++) {
    const t = (turn + i * 0.38) % 1,
      a = i * 2.4,
      far = Math.sqrt((i + 0.5) / count) * 0.72;
    const [x, y] = [X + Math.cos(a) * rx * far, Y + Math.sin(a) * ry * far];
    if (t < 0.45) {
      if (air) tear(air, x, y - 34 * (1 - (t / 0.45) ** 1.5), 2.1);
      continue;
    }
    const after = (t - 0.45) / 0.55,
      wide = 2 + after * 6;
    // Only its line: under it, the ground.
    if (ground && after < 0.85)
      for (let at = 0; at < 6.28; at += 0.18)
        ground.dot(x + Math.cos(at) * wide, y + Math.sin(at) * wide * 0.5, after < 0.45 ? WATER[3] : ICE[2]);
    if (air && after < 0.8)
      for (const side of [-1, 0, 1]) {
        const up = Math.sin((after / 0.8) * Math.PI) * (side === 0 ? 13 : 9),
          size = 1.7 - after * 0.8;
        air.ball(x + side * (2 + after * 9), y - up, size, size, [WATER[3]], { edge: WATER[1] });
      }
  }
}

/** Where the part that goes in front of whoever is there starts, and how much thinner it is. */
const FRONT = { from: Y + 9, thin: 0.05 };

/** What lies behind whoever is in it. `left`: how much of it there still is, from 0 to 1. */
export function mist(turn: number, left = 1): Pose {
  const ground = blank(),
    body = blank();
  bank(body, turn, left, 0, CLOUD.height, 0);
  rain(ground, null, turn, Math.round(10 * left));
  return { ground, body };
}
/** What passes in front: the near side of the bank, at the height of their feet, and the tears, which are not seen through. */
export function veil(turn: number, left = 1): Pose {
  const body = blank(),
    glow = blank();
  // Not the same shreds as behind, or it would be seen that it is one drawing twice.
  bank(body, turn + 0.5, left, FRONT.from, CLOUD.height, FRONT.thin);
  rain(null, glow, turn, Math.round(10 * left));
  return { body, glow };
}
function bank(body: Sketch, turn: number, left: number, from: number, to: number, thin: number): void {
  for (let y = from; y < to; y++)
    for (let x = 0; x < CLOUD.width; x++) {
      const much = thick(x, y, turn, left) - thin;
      if (much <= 0) continue;
      // Lit from above, as everything else.
      const isTop = thick(x, y - 2, turn, left) <= thin;
      body.dot(x, y, isTop || much > 0.24 ? SNOW[4] : much > 0.09 ? SNOW[3] : SNOW[2]);
    }
}
