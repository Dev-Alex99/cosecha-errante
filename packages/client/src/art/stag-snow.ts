import { shadow, type Halves } from './parts.ts';
import { RAMPS, SIGNS, type Color } from './palette.ts';
import { noise } from './pixels.ts';
import { Pen, clamp, dice, type P } from './rock.ts';

// The snow that the White Hunger is made of, the one that the wind takes from it and the one that goes in and out of its
// mouth. Only `pnpm arte` runs it.

const { snow: SNOW, ice: ICE, locust: LOCUST, corn: CORN } = RAMPS;
/** Its mane has its own shade under the light: over the snow of the day, that is what tells it apart. */
export const LOCKS = [
  [LOCUST[0], ICE[0], SNOW[0]],
  [ICE[0], SNOW[0], SNOW[1]],
  [SNOW[0], SNOW[1], SNOW[2], SNOW[4]],
] as const;

/** Of the drawing, of which the game sees this much. */
export const K = 0.87;
export const SIZE = { width: Math.ceil(252 * K), height: Math.ceil(196 * K) };
export const FEET = { x: Math.round(116 * K), y: Math.round(176 * K) };
export const stagPen = (on?: Halves['body']): Pen => new Pen(SIZE.width, SIZE.height, FEET.x, FEET.y, K, on);

/** The snow that it is made of: ribbons that go around, wider the higher they are. `size`: from 0 to 1. `top`: where it goes. */
export function whirl(pen: Pen, turn: number, size: number, top = -13): void {
  const LEVELS = 9;
  const back = stagPen(),
    front = stagPen();
  // It is dark inside.
  for (let level = LEVELS - 1; level >= 0; level--) {
    const high = level / (LEVELS - 1);
    const wide = (12 + high * 20) * (0.55 + size * 0.45);
    back.ball(-4 + high * (top + 4), -3 - high * 58 * size, wide, wide * 0.36 + 2, [level % 2 ? ICE[0] : LOCUST[0]]);
  }
  for (let level = 0; level < LEVELS; level++)
    for (const arm of [0, 1, 2]) {
      const high = level / (LEVELS - 1);
      const wide = (15 + high * 25 + dice(level, 71) * 7) * (0.55 + size * 0.45),
        y = -3 - high * 58 * size + Math.sin((turn + high) * Math.PI * 2) * 2;
      const from = (turn * (level % 2 ? 1 : 2) + arm / 3 + dice(level, 72)) * Math.PI * 2;
      const long = (0.2 + dice(level * 3 + arm, 73) * 0.14) * Math.PI * 2;
      const middle = Math.sin(from + long / 2) > 0;
      // The bottom of it leans ahead, as something that goes somewhere.
      const x = -4 + high * (top + 4) + Math.sin((turn - high * 0.6) * Math.PI * 2) * 4;
      const go = (a: number, r = 1): P => [x + Math.cos(a) * wide * r, y + Math.sin(a) * wide * r * 0.34];
      const thick = 1.4 + dice(level * 3 + arm, 74) * 2.6;
      (middle ? front : back).tube(
        [go(from), go(from + long / 2, 1.3), go(from + long)],
        [0.3, thick, 0.3],
        middle ? (level % 3 ? LOCKS[2] : LOCKS[1]) : LOCKS[0],
      );
    }
  pen.add(back).add(front);
}
/** All that is seen of it in the storm. */
export function flurry(turn: number, size = 1): Halves {
  const pen = stagPen();
  const out: Flake[] = [];
  whirl(pen, turn, size);
  pen.on.contour(ICE[0]);
  for (let i = 0; i < 46; i++) {
    const high = dice(i, 5),
      a = (turn + dice(i, 7)) * Math.PI * 2,
      far = 26 + high * 26 + dice(i, 6) * 16;
    const long = 1 + Math.floor(Math.abs(Math.sin(a)) * (2 + dice(i, 8) * 6));
    out.push([
      pen.x(Math.cos(a) * far - 6) - long / 2,
      pen.y(-high * 74 * size + Math.sin(a) * far * 0.32),
      long,
      SNOW[1 + Math.floor(dice(i, 9) * 4)],
    ]);
  }
  const ground = stagPen(),
    light = stagPen();
  shadow(ground.on, ground.x(0), ground.y(-1), 26 * K, 7 * K);
  // The night does not take all of them.
  for (const [i, [x, y, long, color]] of out.entries()) (i % 4 ? pen : light).on.rect(x, y, long, 1, color);
  return { ground: ground.on, body: pen.on, glow: light.on };
}

const EYES: readonly (Color | null)[] = [SIGNS.eye, SIGNS.spark];
export type Flake = readonly [x: number, y: number, long: number, color: Color];
/** The wind takes it from the ground up, and what is left comes out of the snow. Says where its flakes are. */
export function dissolve(back: Pen, front: Pen, light: Pen, gone: number, turn: number): Flake[] {
  const { width, height } = SIZE,
    loose: Flake[] = [];
  for (let py = 0; py < height; py++)
    for (let px = 0; px < width; px++) {
      const i = py * width + px;
      const color = front.on.colorAt(i) ?? back.on.colorAt(i);
      if (!color) continue;
      const [x, y] = [(px - FEET.x) / K, (py - FEET.y) / K];
      // From its hooves, and from its rump, to its antlers.
      const e = clamp(-y / 128) * 0.72 + clamp((x + 50) / 110) * 0.28 + (noise(x + 90, y + 200, 9) - 0.5) * 0.16;
      if (e > gone) continue;
      front.on.set(i, null);
      back.on.set(i, null);
      // Its eyes are the last to go, and the first to come back.
      if (!EYES.includes(light.on.colorAt(i))) light.on.set(i, null);
      if (dice(px, py, 90) > 0.07) continue;
      const away = (gone - e) * 60 + dice(px, py, 91) * 16;
      const a = (dice(px, py, 94) + turn) * Math.PI * 2;
      const own = (SNOW as readonly Color[]).indexOf(color);
      loose.push([
        Math.round(px - away * 0.7 + Math.cos(a) * 5),
        Math.round(py - away * 0.2 + Math.sin(a) * 4),
        2 + Math.floor(dice(px, py, 92) ** 2 * 9),
        own >= 0
          ? SNOW[Math.min(4, own + 1)]
          : dice(px, py, 93) < 0.4
            ? ICE[1]
            : SNOW[1 + Math.floor(dice(px, py, 95) * 4)],
      ]);
    }
  return loose;
}
/** The ground freezes where it stands. */
export function frozen(ground: Pen): void {
  ground.paint([-62, -20, 62, 20], (x, y) => {
    const a = Math.atan2(y * 3, x);
    const far =
      Math.hypot(x / 54, y / 14.5) + (noise(x + 100, y * 2 + 100, 9) - 0.5) * 0.34 + Math.abs(Math.sin(a * 8)) * 0.08;
    if (far > 1) return null;
    return far > 0.92 ? SNOW[4] : far > 0.7 ? ICE[3] : noise(x + 300, y * 2 + 60, 5) > 0.55 ? ICE[3] : ICE[2];
  });
}

/** Whose mouth it is, and what goes into it. */
interface Gulp {
  mouth: P;
  /** From 0 to 1, and how far what goes by has got. */
  much: number;
  turn: number;
  /** What there is in the store, and not the cold around. */
  isFood?: boolean;
}
/** All that is around goes into its mouth, in ribbons that turn on their way. */
export function inhaled(light: Pen, { mouth, much, turn, isFood = false }: Gulp): void {
  const [pale, bright] = isFood ? [CORN[2], CORN[4]] : [ICE[3], ICE[4]];
  for (let i = 0; i < 14; i++) {
    const a = (-0.85 + (i / 13) * 1.4) * Math.PI * 0.62;
    // Each one comes closer, and starts again from far away.
    const t = (dice(i, 51) + 1 - turn) % 1;
    const near = 4 + t * 38 * much,
      far = near + 5 + (1 - t) * 13 * much;
    const go = (r: number): P => {
      const own = a + r * 0.022;
      return [mouth[0] + Math.cos(own) * r, mouth[1] + Math.sin(own) * r * 0.85];
    };
    if (isFood && i % 2) light.ball(...go(near), 2, 1.6, [i % 4 === 1 ? CORN[3] : RAMPS.pumpkin[3]]);
    else light.tube([go(near), go((near + far) / 2), go(far)], [1.4, 0.9, 0.3], [i % 3 ? bright : pale]);
  }
  light.ball(...mouth, 2 + much * 2, 1.6 + much * 1.6, [pale]).ball(...mouth, 1 + much * 1.4, 1 + much, [bright]);
}

/** And what comes out of it: a cloud of ice that opens as it goes, with needles in it. */
export function exhaled(light: Pen, { mouth, much, turn }: Gulp): void {
  for (let i = 0; i < 26; i++) {
    const t = (dice(i, 61) + turn) % 1,
      a = (dice(i, 62) - 0.5) * 0.95 + 0.34;
    const r = 4 + t * 52 * much;
    const at: P = [mouth[0] + Math.cos(a) * r, mouth[1] + Math.sin(a) * r];
    const size = (1 + Math.sin(Math.min(1, t * 1.2) * Math.PI) * 5.5) * (0.6 + dice(i, 63) * 0.6) * much;
    if (i % 3) light.ball(...at, size, size * 0.8, t > 0.6 ? [ICE[2], ICE[3]] : [ICE[3], ICE[4], SNOW[4]]);
    else light.tube([at, [at[0] + Math.cos(a) * 9, at[1] + Math.sin(a) * 9]], [1, 0.3], [ICE[4]]);
  }
}
