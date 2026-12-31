import { INK, RAMPS, type Color, type Ramp } from '../palette.ts';
import { Pen, cell, clamp, dice, lerp, noise, stepOf, type P } from './pen.ts';

// A prototype for issue #159: what the buildings of the village are made of. Seen like the rest of the game: the front, and
// the roof from a bit above. Their feet are the middle of the front.

const {
  ash: ASH,
  root: WOOD,
  straw: STRAW,
  linen: LINEN,
  pumpkin: CLAY,
  wing: GLASS,
  spring: MOSS,
  leaf: LEAF,
  blossom: PINK,
  wetSoil: BLACK,
} = RAMPS;

export type Stage = 'ruin' | 'half' | 'done';
export interface Built {
  body: Pen;
  /** What shines by night. */
  glow: Pen;
  ground: Pen;
  /** Where light comes out, from its feet, and how far it reaches. */
  lights: { x: number; y: number; radius: number; color: Color }[];
}
export const HOUSE = { width: 210, height: 230 };
export const DOOR = { x: 105, y: 196 };
export const make = (): Pen => new Pen(HOUSE.width, HOUSE.height, DOOR.x, DOOR.y);
export const start = (): Built => ({ body: make(), glow: make(), ground: make(), lights: [] });

export const inside = (points: readonly P[], x: number, y: number): boolean => {
  let odd = false;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) odd = !odd;
  });
  return odd;
};
export type Skin = (x: number, y: number) => Color | null;
/** A flat piece with whatever covers it. */
export function area(pen: Pen, points: readonly P[], skin: Skin, edge: Color | undefined = INK): void {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  pen.paint(
    [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1],
    (x, y) => (inside(points, x, y) ? skin(x, y) : null),
    edge,
  );
}
export const box = (x0: number, y0: number, x1: number, y1: number): P[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// What things are covered with. `light` goes from -0.35 to 1.
export const boards =
  (ramp: Ramp, light: number, salt = 0, wide = 5): Skin =>
  (x, y) => {
    const board = Math.floor((x + 200) / wide);
    if ((x + 200) % wide < 1) return stepOf(ramp, light - 0.42);
    const knot = noise(board * 40 + salt, y + 300, 6) - 0.5;
    return stepOf(ramp, light + (dice(board, salt) - 0.5) * 0.26 + knot * 0.24);
  };
export const plaster =
  (ramp: Ramp, light: number, foot = 0, salt = 0): Skin =>
  (x, y) =>
    stepOf(ramp, light + (noise(x + 300 + salt, y + 300, 8) - 0.5) * 0.3 - clamp((y - foot + 7) / 8) * 0.28);
export const stones =
  (ramp: Ramp, light: number, salt = 0, size = 7): Skin =>
  (x, y) => {
    const { id, gap, sy } = cell(x + 300, (y + 300) * 1.5, size, 5 + salt);
    if (gap < 1.05) return stepOf(ramp, light - 0.5);
    return stepOf(ramp, light + (id - 0.5) * 0.36 + ((y + 300) * 1.5 < sy - 1 ? 0.2 : 0));
  };
export const thatch =
  (ramp: Ramp, light: number, salt = 0): Skin =>
  (x, y) => {
    const wave = noise(x + 400, salt + 50, 6) * 4;
    const row = Math.floor((y + 400 + wave) / 8),
      line = (y + 400 + wave) / 8 - row;
    const strand = noise((x + 400) * 2.2, (y + 400) * 0.32 + row * 60, 2.4) - 0.5;
    return stepOf(ramp, light + strand * 0.5 + (line < 0.2 ? 0.2 : line > 0.78 ? -0.34 : 0));
  };
export const tiles =
  (ramp: Ramp, light: number, salt = 0): Skin =>
  (x, y) => {
    const row = Math.floor((y + 400) / 5),
      line = Math.floor(y + 400) % 5;
    const px = x + 400 + (row % 2) * 3;
    const across = Math.floor(px) % 6,
      tile = Math.floor(px / 6);
    if (line === 4 && across > 0 && across < 5) return stepOf(ramp, light - 0.42);
    if (line === 3 && (across === 0 || across === 5)) return stepOf(ramp, light - 0.42);
    return stepOf(
      ramp,
      light + (dice(tile, row, salt) - 0.5) * 0.34 + (line === 0 ? 0.2 : 0) + (across === 1 ? 0.08 : 0),
    );
  };

export const beam = (pen: Pen, from: P, to: P, wide = 1.6, ramp: Ramp = WOOD): void => {
  pen.tube([from, to], [wide, wide], ramp, { edge: INK });
};
export const shade = (pen: Pen, x0: number, x1: number, deep: number): void => {
  pen.poly(
    [
      [x0, -deep],
      [x1 + 6, -deep],
      [x1 + 14, 3],
      [x0 + 2, 5],
    ],
    RAMPS.woods[0],
  );
};

export function window(
  b: Built,
  x: number,
  y: number,
  w: number,
  h: number,
  lit = true,
  frame: Color = LINEN[3],
): void {
  b.body.poly(box(x - w / 2 - 1.5, y - h / 2 - 1.5, x + w / 2 + 1.5, y + h / 2 + 1.5), frame, { edge: INK });
  area(
    b.body,
    box(x - w / 2, y - h / 2, x + w / 2, y + h / 2),
    (u, v) =>
      lit ? (v - y + (u - x) * 0.4 < 0 ? STRAW[4] : STRAW[3]) : (u - x) * 0.7 + v - y < -1 ? GLASS[1] : GLASS[0],
    undefined,
  );
  b.body
    .poly(box(x - 0.5, y - h / 2, x + 0.5, y + h / 2), frame)
    .poly(box(x - w / 2, y - 0.5, x + w / 2, y + 0.5), frame);
  if (!lit) return;
  area(
    b.glow,
    box(x - w / 2, y - h / 2, x + w / 2, y + h / 2),
    (u, v) => (Math.abs(u - x) < 0.6 || Math.abs(v - y) < 0.6 ? null : STRAW[4]),
    undefined,
  );
  b.lights.push({ x, y: Math.min(0, y + 14), radius: 34, color: STRAW[3] });
}
export function flowers(pen: Pen, x: number, y: number, w: number, ramp: Ramp = PINK): void {
  pen.poly(box(x - w / 2, y, x + w / 2, y + 3), WOOD[2], { edge: INK });
  for (let i = 0; i < w / 2; i++) {
    const at = x - w / 2 + 1 + i * 2;
    pen.ball(at, y - 1, 1.6, 1.5, [LEAF[1 + (i % 2)]]);
    if (i % 2 === 0) pen.rect(at, y - 3, 2, 2, ramp[3]).dot(at, y - 3, ramp[4]);
  }
}
/** What grows where nobody lives. */
export function ivy(pen: Pen, from: P, to: P, count: number, salt = 0): void {
  for (let i = 0; i < count; i++) {
    const t = (i + dice(i, salt)) / count;
    const [x, y] = [
      lerp(from[0], to[0], t) + (dice(i, salt + 1) - 0.5) * 7,
      lerp(from[1], to[1], t) + (dice(i, salt + 2) - 0.5) * 7,
    ];
    const r = 2 + dice(i, salt + 3) * 2.6;
    pen.ball(x, y, r, r * 0.85, [MOSS[0], MOSS[1], MOSS[2], MOSS[3]], { edge: MOSS[0] });
  }
  for (let i = 0; i < count / 4; i++) {
    const t = dice(i, salt + 9);
    pen.rect(lerp(from[0], to[0], t), lerp(from[1], to[1], t) - 2, 2, 2, PINK[3]);
  }
}
export function rubble(pen: Pen, x: number, y: number, wide: number, count: number, ramp: Ramp, salt = 0): void {
  for (let i = 0; i < count; i++) {
    const r = 2 + dice(i, salt) * 3.4;
    pen.rock([x + (dice(i, salt + 1) - 0.5) * wide, y + (dice(i, salt + 2) - 0.5) * wide * 0.2], [r, r * 0.75], ramp, {
      size: 4,
      salt: i,
      square: 3,
    });
  }
}
/** Four walls without a roof, broken as if something had bitten them. `tall`: what is left of them, from 0 to 1 along the front. */
export function shellOf(
  b: Built,
  x0: number,
  x1: number,
  high: number,
  deep: number,
  skin: (light: number) => Skin,
  left: (t: number) => number,
  salt = 0,
): void {
  const pen = b.body;
  const jag = (t: number, n: number): number =>
    high * clamp(left(t) + (noise(t * 90 + n * 50, salt + 10, 7) - 0.5) * 0.5, 0.06, 1);
  // The floor, where grass has come back.
  area(pen, box(x0, -deep, x1, 0), (x, y) =>
    noise(x + 80, y + 80 + salt, 6) > 0.52 ? MOSS[1] : noise(x + 90, y + salt, 3) > 0.5 ? BLACK[1] : BLACK[2],
  );
  const wall = (from: P, to: P, n: number, light: number): void => {
    const steps = 26;
    const top: P[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return [lerp(from[0], to[0], t), lerp(from[1], to[1], t) - Math.round(jag(n === 1 ? 1 - t * 0.4 : t, n) / 3) * 3];
    });
    const points = [...top, to, from];
    area(pen, points, skin(light));
    // The thickness of the wall takes the light.
    top.forEach(([x, y], i) => i > 0 && pen.tube([top[i - 1], [x, y]], [0.8, 0.8], [ASH[3]]));
  };
  wall([x0, -deep], [x1, -deep], 1, -0.12);
  wall([x0, 0], [x1, 0], 0, 0.5);
}

/** Poles, boards and a ladder in front of what is being built. */
export function scaffold(pen: Pen, x0: number, x1: number, high: number, salt = 0): void {
  const many = Math.max(2, Math.round((x1 - x0) / 22));
  for (let i = 0; i <= many; i++)
    beam(
      pen,
      [lerp(x0, x1, i / many), 4],
      [lerp(x0, x1, i / many) + 0.5, -high - 6 - dice(i, salt) * 6],
      1,
      WOOD.slice(1),
    );
  for (let y = 18; y <= high; y += 20) {
    pen
      .poly(box(x0 - 4, -y, x1 + 4, -y + 3), WOOD[3], { edge: INK })
      .poly(box(x0 - 4, -y + 2, x1 + 4, -y + 3), WOOD[2]);
  }
  beam(pen, [x0, -2], [lerp(x0, x1, 1 / many), -18], 0.7, WOOD.slice(1));
  const lx = lerp(x0, x1, 0.72);
  for (const dx of [0, 6])
    pen.tube(
      [
        [lx + dx, 5],
        [lx + dx + 4, -high - 4],
      ],
      [0.7],
      [WOOD[3]],
      { edge: INK },
    );
  for (let y = 0; y < high; y += 4)
    pen.poly(box(lx + 0.8 + (y / high) * 4, -y, lx + 5.6 + (y / high) * 4, -y + 1), WOOD[3]);
}

export function crate(pen: Pen, x: number, y: number, what: number): void {
  area(pen, box(x - 6, y - 7, x + 6, y), boards(WOOD.slice(1), 0.5, x, 4));
  const [ramp, tall] = what === 0 ? [RAMPS.corn, 3] : what === 1 ? [CLAY, 3.2] : [RAMPS.chili, 2.6];
  for (const dx of [-3.8, 0.2, 3.8]) pen.ball(x + dx, y - 8, 2.7, tall, ramp.slice(1), { edge: INK });
  pen.poly(box(x - 6.5, y - 7.5, x + 6.5, y - 5.5), WOOD[3], { edge: INK });
}
export function barrel(pen: Pen, x: number, y: number): void {
  pen.tube(
    [
      [x, y - 11],
      [x, y - 2],
    ],
    [4.6, 5.4],
    WOOD.slice(1),
    { edge: INK },
  );
  for (const dy of [-10, -4])
    pen.tube(
      [
        [x - 4.6, y + dy],
        [x, y + dy + 1.4],
        [x + 4.6, y + dy],
      ],
      [0.6],
      [ASH[1]],
    );
  pen.ball(x, y - 13, 4.4, 1.8, [WOOD[3]], { edge: INK });
}
