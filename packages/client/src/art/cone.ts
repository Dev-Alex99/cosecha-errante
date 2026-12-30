import { RAMPS } from './palette.ts';
import { shadow, wave, type Pose } from './parts.ts';
import { X, Y, blank, grain } from './scenery.ts';
import { mix } from './sketch.ts';

// A volcano and what comes out of it.

const { basalt: ROCK, ash: ASH, lava: LAVA } = RAMPS;
const DARK = ROCK[0];

/** A small volcano: its lava runs down two sides, brighter where the wave goes by. */
export function cone(turn: number): Pose {
  const body = blank(),
    glow = blank();
  const [wide, tall, mouth] = [66, 62, 15];
  const half = (up: number): number => mix(wide, mouth, 1 - (1 - up) ** 1.9);
  for (let dy = 0; dy <= tall; dy++) {
    const up = dy / tall,
      h = half(up);
    for (let dx = -Math.floor(h); dx <= h; dx++) {
      const side = dx / h,
        fold = Math.sin(side * 7 + Math.sin(up * 9) * 0.5) * 0.24 + Math.sin(side * 17 + up * 4) * 0.12;
      const light = 0.5 - side * 0.34 + fold + up * 0.12;
      const color = Math.abs(side) > 0.97 ? DARK : ROCK[Math.max(0, Math.min(4, Math.floor(light * 4.6)))];
      // Its foot is not a straight line.
      if (dy < 5 && dy < Math.abs(Math.sin(dx * 0.23)) * 4 + (dx * dx) / 1400) continue;
      body.dot(X + dx, Y - dy, color);
    }
  }
  grain(body, ROCK, 4, 0.22);
  const top = Y - tall;
  body.ball(X, top, mouth + 1, 5, [ROCK[3]], { edge: DARK }).ball(X, top + 1, mouth - 2, 3.4, [LAVA[0]]);
  glow.ball(X, top + 1, mouth - 4, 2.6, [LAVA[2]]).ball(X + wave(turn) * 2, top + 1, mouth - 8, 1.6, [LAVA[4]]);
  const run = (points: [number, number][], wide0: number, phase: number): void => {
    for (let i = 0; i < 30; i++) {
      const t = i / 29,
        [[x0, y0], [x1, y1], [x2, y2]] = points;
      const x = X + (1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t * t * x2,
        y = top + (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2;
      const w = wide0 * (0.75 + 0.35 * Math.sin(t * 9 + phase));
      const heat = Math.sin((t * 2.2 - turn + phase) * Math.PI * 2);
      glow.ball(x, y, w + 1, 2, [LAVA[1]]);
      glow.ball(x, y, w, 1.6, [heat > 0.55 ? LAVA[4] : heat > -0.2 ? LAVA[3] : LAVA[2]]);
    }
  };
  run(
    [
      [-4, 3],
      [-12, 26],
      [-33, 58],
    ],
    2.6,
    0.1,
  );
  run(
    [
      [6, 4],
      [7, 30],
      [22, 60],
    ],
    2,
    0.5,
  );
  run(
    [
      [-1, 4],
      [2, 20],
      [-6, 34],
    ],
    1.4,
    0.8,
  );
  return { ground: shadow(blank(), X + 6, Y, 70, 12), body, glow };
}

/** It rises, opens and is lost. The same one after the other, so that there is always some. */
export const smoke = (turn: number): Pose => {
  const body = blank();
  for (let i = 5; i >= 0; i--) {
    const t = (turn + i) / 6;
    const r = 5 + t * 13 * (1 - Math.max(0, t - 0.7) * 2.6);
    if (r < 1.5) continue;
    body.ball(
      X + 4 - t * 26 + Math.sin(i * 2.3) * 4 * t,
      Y - 6 - t * 74,
      r,
      r * 0.8,
      t < 0.3 ? [ASH[0], ASH[1], ASH[2]] : ASH.slice(0, 3),
      { edge: ROCK[2] },
    );
  }
  return { body: grain(body, ASH.slice(0, 3), 5, 0.2) };
};
