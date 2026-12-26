import { ARENA_RX, ARENA_RY } from '@ce/shared';
import { hex, noise, raster, type Img } from './paint.ts';

// The big pictures, made by code: the beast and the land it walks on.

const RIM = 26,
  LIP = 24;
export const SHELL_W = (ARENA_RX + RIM) * 2;
export const SHELL_H = (ARENA_RY + RIM) * 2 + LIP;

/** Caparazón: prado arriba, anillo de placas alrededor y canto visible abajo. */
export function shell(): Img {
  const rx = ARENA_RX + RIM,
    ry = ARENA_RY + RIM;
  const grass = ['#4c8a45', '#5a9c4b', '#69ad51', '#7dbd59'].map(hex);
  const plate = ['#6d5a4d', '#83705c', '#9b886d', '#b5a27f'].map(hex);
  const dark = hex('#3a2c33'),
    side = ['#4a3a3b', '#5a4844'].map(hex);
  return raster(SHELL_W, SHELL_H, (px, py) => {
    const x = px - rx,
      y = py - ry;
    const outer = Math.hypot(x / rx, y / ry);
    if (outer > 1) {
      if (y < 0 || Math.hypot(x / rx, (y - LIP) / ry) > 1) return null;
      const seg = Math.floor(Math.atan2(y, x) * 14);
      return Math.hypot(x / rx, (y - LIP + 2) / ry) > 1 ? dark : side[seg & 1];
    }
    const inner = Math.hypot(x / (ARENA_RX + 5), y / (ARENA_RY + 5));
    if (inner > 1) {
      const a = (Math.atan2(y / ry, x / rx) / (Math.PI * 2)) * 34,
        f = a - Math.floor(a);
      if (f < 0.05 || outer > 0.993 || inner < 1.008) return dark;
      const light = 1.7 - f * 1.4 - (y / ry) * 0.7 + noise(px, py, 5) * 0.9;
      return plate[Math.max(0, Math.min(3, Math.floor(light + 0.4)))];
    }
    const n = noise(px, py, 48) * 1.7 + noise(px, py, 12) * 0.9 + noise(px, py, 2) * 0.7 - (inner > 0.955 ? 1.3 : 0);
    // Senderos de tierra entre el corazón, los bancales y la boca.
    const path = Math.min(
      Math.abs(y) + (x < -20 ? 40 : 0),
      Math.abs(Math.abs(y) - 74) + (Math.abs(x) < 72 ? 0 : 40),
      Math.abs(x) + (Math.abs(y) < 80 ? 0 : 40),
    );
    if (path + noise(px, py, 8) * 7 < 10) return noise(px, py, 3) > 0.62 ? hex('#a9835a') : hex('#b8925f');
    return grass[Math.max(0, Math.min(3, Math.floor(n)))];
  });
}

/** Piel de la bestia: elipse con volumen, manchas y contorno. */
export function hide(w: number, h: number, extra?: (x: number, y: number) => [number, number, number] | null): Img {
  const skin = ['#3f5a58', '#507069', '#66877a', '#82a08a'].map(hex),
    dark = hex('#24303a');
  return raster(w, h, (px, py) => {
    const x = (px - w / 2 + 0.5) / (w / 2),
      y = (py - h / 2 + 0.5) / (h / 2),
      d = Math.hypot(x, y);
    if (d > 1) return null;
    const e = extra?.(px, py);
    if (e) return e;
    if (d > 1 - 5 / Math.min(w, h)) return dark;
    const l = 2.1 - y * 1.5 - d * 0.7 + (noise(px, py, 9) - 0.5) * 1.5;
    return skin[Math.max(0, Math.min(3, Math.floor(l)))];
  });
}

export function head(): Img {
  const w = 104,
    h = 84;
  const eye =
    (cy: number) =>
    (x: number, y: number): [number, number, number] | null => {
      const d = Math.hypot((x - 66) / 9, (y - cy) / 7);
      if (d > 1) return null;
      if (d > 0.8) return hex('#24303a');
      if (Math.hypot(x - 69, y - cy) < 3.4) return hex('#2a1b2d');
      return Math.hypot(x - 63, y - cy + 3) < 1.6 ? hex('#ffffff') : hex('#ffcf56');
    };
  const a = eye(20),
    b = eye(64);
  return hide(
    w,
    h,
    (x, y) =>
      a(x, y) ??
      b(x, y) ??
      (x > 90 && Math.abs(Math.abs(y - 42) - 8) < 2 ? hex('#24303a') : null) ??
      (x > 26 && x < 30 && Math.abs(y - 42) < 26 && noise(x, y, 4) > 0.3 ? hex('#3f5a58') : null),
  );
}

export function ground(): Img {
  const S = 256,
    c = ['#54684a', '#5f7550', '#6b8357', '#7b9160'].map(hex),
    sand = hex('#94895f');
  return raster(S, S, (x, y) => {
    const n = noise(x, y, 64, S) * 2.2 + noise(x, y, 16, S) * 1.4 + noise(x, y, 4, S) * 0.5;
    if (noise(x + 90, y, 64, S) * 0.75 + noise(x, y, 8, S) * 0.25 > 0.72) return sand;
    return c[Math.max(0, Math.min(3, Math.floor(n)))];
  });
}
