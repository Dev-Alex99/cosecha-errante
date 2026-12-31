import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { shadow, type Pose } from './parts.ts';
import { noise } from './pixels.ts';
import { Pen, cell, clamp, dice, lerp, type P } from './rock.ts';

// The colossus of slag: under a crust of ash, cold, there is a fire that never went out. One of its arms is a hammer. It
// looks to the right. Only `pnpm arte` runs it.

const { basalt: BASALT, ash: ASH, lava: LAVA, heart: HEART } = RAMPS;
/**
 * Its crust, cold, and when a chilli has got it red. Cold it is pale, as what has burnt to the end: with the greys of
 * the ground of the volcano it was lost in it.
 */
const COLD: Ramp = [BASALT[2], ASH[0], ASH[1], ASH[3], ASH[4], RAMPS.linen[3], RAMPS.linen[4]];
/** What there is under the crust, once it has fallen: dark, so that the lava in its cracks is what is seen. */
const CHARRED: Ramp = [BASALT[0], BASALT[1], BASALT[2], BASALT[3], ASH[1], ASH[2], ASH[3]];
const HOT: Ramp = [BASALT[0], BASALT[1], BASALT[1], LAVA[0], LAVA[0], LAVA[1], LAVA[2]];
const rampOf = (heat: number): Ramp => (heat > 0.5 ? HOT : heat > 0.35 ? CHARRED : COLD);

export interface Slag {
  /** From 0, cold, to 1, red all over. In between, its cracks are full of lava. */
  heat?: number;
  /** From 0, on the ground, to 1: the hammer over its head. */
  arm?: number;
  /** From 0 to 1: from over its head down to the ground ahead of it. */
  strike?: number;
  /** From 0 to 1: how open its chest is. */
  open?: number;
  up?: number;
  lean?: number;
  eyes?: Color;
  jaw?: number;
}
/** Of the drawing, of which the game sees this much. */
const K = 0.88;
export const SIZE = { width: Math.ceil(250 * K), height: Math.ceil(210 * K) };
export const FEET = { x: Math.round(118 * K), y: Math.round(190 * K) };
export const slagPen = (on?: Pen['on']): Pen => new Pen(SIZE.width, SIZE.height, FEET.x, FEET.y, K, on);

export function colossus(how: Slag = {}): Required<Pose> {
  const { heat = 0, arm = 0, strike = 0, open = 0, up = 0, lean = 0, eyes = SIGNS.eye, jaw = 0 } = how;
  const pen = slagPen();
  const light = pen.blank(),
    ground = pen.blank();
  shadow(ground.on, ground.x(-4), ground.y(-2), 58 * K, 15 * K);

  /** A block of its body. What is painted later covers what shone there. */
  const block = (
    at: P,
    size: P,
    { salt = 1, cell: facet = 8, bias = 0, turn = 0, square = 2.5, far = false, more = 0 } = {},
  ): void => {
    const covered = pen.blank();
    const shine = pen.blank();
    const h = clamp(heat + more);
    const ramp = rampOf(h);
    covered.rock(at, size, far ? ramp.slice(0, -2) : ramp, {
      size: h > 0.5 ? facet * 1.25 : facet,
      salt,
      turn,
      square,
      bias: bias - (far ? 0.25 : 0),
      seam: (x, y, gap) => {
        const warm = noise(x + 200, y + 200 + salt * 31, 13);
        const wide = 0.55 + h * 0.75 + (open > 0 ? 0.25 : 0);
        // Red hot, what is close to a seam glows too.
        if (h > 0.5 && gap >= wide) return gap < 2.6 ? LAVA[2] : gap < 3.4 ? LAVA[1] : null;
        if (gap > wide) return null;
        // Cold, only deep down there is something red here and there.
        if (h < 0.3) return warm > 0.66 ? (warm > 0.74 ? LAVA[1] : LAVA[0]) : BASALT[0];
        return gap < wide * 0.6 ? LAVA[4] : LAVA[3];
      },
    });
    covered.on.pixels.forEach((color, i) => {
      if (!color) return;
      light.on.pixels[i] = null;
      if (color === LAVA[4] || color === LAVA[3] || (h > 0.5 && color === LAVA[2]) || (h < 0.3 && color === LAVA[1]))
        shine.on.pixels[i] = color;
    });
    pen.add(covered, INK);
    // Neither does it shine on the line that parts it from what is behind.
    const w = pen.on.width;
    covered.on.pixels.forEach((color, i) => {
      if (color)
        for (const near of [i - 1, i + 1, i - w, i + w]) if (!covered.on.pixels[near]) light.on.pixels[near] = null;
    });
    light.add(shine);
  };
  /** Ash that has settled on what looks up. */
  const settled = (at: P, size: P, much: number, salt: number): void => {
    if (heat > 0.35) return;
    pen.paint([at[0] - size[0], at[1] - size[1] - 3, at[0] + size[0], at[1] + size[1]], (x, y) => {
      const u = (x - at[0]) / size[0];
      if (Math.abs(u) > 0.93) return null;
      const top = at[1] - size[1] * (1 - Math.abs(u) ** 2.5) ** (1 / 2.5);
      const deep = much * (0.5 + noise(x + salt * 17, 40, 5) * 1.1) * Math.sqrt(1 - u * u);
      return y > top - 0.6 && y < top + deep ? (y < top + deep * 0.55 ? RAMPS.linen[3] : ASH[4]) : null;
    });
  };
  const smoke = pen.blank();
  /** A column of basalt that smokes. */
  const chimney = (x: number, foot: number, tall: number, wide: number, tilt: number): void => {
    const top = foot - tall;
    const tip = x + tilt;
    const ramp = rampOf(heat);
    pen.poly(
      [
        [x - wide, foot],
        [tip - wide, top],
        [tip + wide, top],
        [x + wide, foot],
      ],
      ramp[2],
      { edge: INK },
    );
    pen.poly(
      [
        [x - wide, foot],
        [tip - wide, top],
        [tip - wide * 0.25, top + 1],
        [x - wide * 0.25, foot],
      ],
      ramp[4],
    );
    pen.poly(
      [
        [x + wide * 0.5, foot],
        [tip + wide * 0.5, top],
        [tip + wide, top],
        [x + wide, foot],
      ],
      ramp[1],
    );
    for (let i = 1; i < 4; i++) {
      const y = foot - (tall * i) / 4 + dice(i, x + 60) * 3;
      const at = lerp(x, tip, (foot - y) / tall);
      pen.tube(
        [
          [at - wide + 0.5, y],
          [at - wide * 0.2, y + 1.4],
          [at + wide - 0.5, y - 0.4],
        ],
        [0.4, 0.4],
        [ramp[1]],
      );
    }
    pen.ball(tip, top, wide + 0.4, wide * 0.5, [ramp[5]], { edge: INK });
    pen.ball(tip, top + 0.2, wide * 0.66, wide * 0.3, [BASALT[0]]);
    // Smoke that leans back, thicker the more it burns.
    const much = heat > 0.4 || open > 0 ? 5 : 3;
    for (let i = much; i >= 0; i--) {
      const t = i / 5;
      const [sx, sy] = [tip - 2 - t * 15 - dice(i, x + 90) * 5, top - 3 - t * 21 - dice(i, x + 91) * 3];
      const r = (1.6 + t * 4.4) * (wide / 6.4) * (i === much ? 0.6 : 1);
      smoke.ball(sx, sy, r, r * 0.84, much > 3 ? [BASALT[2], ASH[0], ASH[1]] : [ASH[1], ASH[2], ASH[3]]);
    }
    light.ball(tip, top + 0.5, wide * 0.6, wide * 0.26, [heat > 0.4 || open > 0 ? LAVA[4] : LAVA[1]]);
  };

  const body: P = [-2 + lean * 6, -54 - up];
  // The arm and the leg of the other side.
  block([17, -13], [12, 14], { salt: 11, far: true });
  block([body[0] + 30, body[1] - 4], [11, 11], { salt: 12, far: true });
  const elbow: P = [body[0] + 45 + arm * 2, body[1] + 12];
  block([lerp(body[0] + 32, elbow[0], 0.7), lerp(body[1], elbow[1], 0.7)], [9, 12], {
    salt: 13,
    far: true,
    turn: -0.08,
  });
  block([elbow[0] + 2, elbow[1] + 18], [10, 15], { salt: 14, far: true, turn: 0.02 });
  for (const [i, dx] of [-7, 0, 7].entries())
    pen.tube(
      [
        [elbow[0] + 2 + dx * 0.8, elbow[1] + 30],
        [elbow[0] + 4 + dx * 1.2, elbow[1] + 39 + (i % 2)],
      ],
      [3.2, 1.6],
      COLD.slice(0, 4),
      { edge: INK },
    );

  chimney(body[0] - 27, body[1] - 14, 24, 6, -7);
  chimney(body[0] + 11, body[1] - 20, 23, 5.4, 4);
  chimney(body[0] - 14, body[1] - 20, 36, 7.2, -4);
  chimney(body[0] - 1, body[1] - 20, 30, 6.4, 1);

  under(pen, smoke);

  // Its bulk, wider at the shoulders.
  block([body[0] + 2, body[1] + 24], [23, 17], { salt: 3, bias: -0.16 });
  block(body, [36, 29], { salt: 2, cell: 10 });
  settled(body, [36, 29], 5, 3);
  chest(pen, light, [body[0] + 13, body[1] + 6], how);

  // The head has no neck: a lump ahead of the shoulders, with a brow. It is what has to be found first.
  const head: P = [body[0] + 33 + lean * 5, body[1] - 15 + lean * 5];
  block([head[0] + 2, head[1] + 13 + jaw * 6], [14, 8], { salt: 21, cell: 7, bias: -0.2 });
  if (jaw > 0.2)
    light
      .ball(head[0] + 5, head[1] + 8 + jaw * 3, 11, 3.4 * jaw, [LAVA[3]])
      .ball(head[0] + 5, head[1] + 8 + jaw * 3, 7.5, 2 * jaw, [LAVA[4]]);
  block(head, [18, 14], { salt: 22, cell: 8, square: 3 });
  settled(head, [18, 14], 4, 9);
  // A slot as dark as ink, also when all the rest burns.
  const slot: P[] = [
    [head[0] - 7, head[1] - 3],
    [head[0] + 18, head[1] - 4],
    [head[0] + 17, head[1] + 7],
    [head[0] - 5, head[1] + 6],
  ];
  pen.poly(slot, BASALT[0], { edge: INK });
  light.on.repaint((color, px, py) =>
    Math.abs((px - light.ox) / K - head[0] - 5) < 14 && Math.abs((py - light.oy) / K - head[1] - 1.5) < 7
      ? null
      : color,
  );
  for (const [dx, w] of [
    [-3, 6],
    [8, 7],
  ]) {
    const [x, y] = [Math.round(light.x(head[0] + dx)), Math.round(light.y(head[1]))];
    light.on.rect(x, y, w, 3, eyes).rect(x + (dx < 0 ? 0 : 2), y - 1, w - 2, 1, eyes);
  }

  block([-15, -14], [15, 15], { salt: 5, cell: 9 });
  // The hammer: from the shoulder it only gets bigger.
  const shoulder: P = [body[0] - 25 - arm * 2, body[1] - 10 - arm * 3];
  const between = (rest: P, high: P, down: P): P => {
    const at: P = [lerp(rest[0], high[0], arm), lerp(rest[1], high[1], arm)];
    return [lerp(at[0], down[0], strike), lerp(at[1], down[1], strike)];
  };
  const fore = between(
    [shoulder[0] - 17, shoulder[1] + 22],
    [shoulder[0] - 19, shoulder[1] - 24],
    [shoulder[0] + 22, shoulder[1] + 12],
  );
  const fist = between([shoulder[0] - 13, -20], [shoulder[0] + 8, shoulder[1] - 60], [shoulder[0] + 46, -19]);
  const turn = lerp(lerp(0.01, 0.46, arm), -0.04, strike);
  const [c, n] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
  const onFist = (dx: number, dy: number): P => [fist[0] + dx * c - dy * n, fist[1] + dx * n + dy * c];
  const palm = (): void => {
    block([lerp(shoulder[0], fore[0], 0.7), lerp(shoulder[1], fore[1], 0.7)], [11, 13], {
      salt: 31,
      cell: 8,
      turn: arm * 0.05,
    });
    block([lerp(fore[0], fist[0], 0.3), lerp(fore[1], fist[1], 0.3)], [15, 15], { salt: 32, cell: 9 });
    block(fist, [25, 19], { salt: 33, cell: 11, square: 4, turn });
    // The edge that lands: knuckles as big as a head.
    for (const [i, dx] of [-15, 0, 15].entries())
      block(onFist(dx, 13), [8.6, 7.4], { salt: 40 + i, cell: 8, square: 3, turn, bias: -0.08 });
    if (arm < 0.5 && strike === 0) settled(fist, [25, 19], 4, 13);
  };
  if (arm > 0.5 && strike < 0.5) {
    palm();
    block(shoulder, [18, 16], { salt: 4, cell: 9 });
  } else {
    block(shoulder, [18, 16], { salt: 4, cell: 9 });
    palm();
  }
  settled(shoulder, [18, 16], 4.5, 5);
  return { ground: ground.on, body: pen.on, glow: light.on };
}

/** The furnace of its chest: shut there is only a glimmer between bars, and open, a heart that burns. */
function chest(pen: Pen, light: Pen, [x, y]: P, { open = 0, heat = 0 }: Slag): void {
  if (open <= 0) {
    pen.ball(x, y, 11, 9, [BASALT[0]], { edge: BASALT[1] });
    light
      .ball(x, y + 1, 9.5, 7, [heat > 0.4 ? LAVA[3] : LAVA[0]])
      .ball(x, y + 2, 7, 4.5, [heat > 0.4 ? LAVA[4] : LAVA[1]]);
    for (const dx of [-6, 0, 6]) {
      pen.tube(
        [
          [x + dx, y - 9],
          [x + dx + 1, y + 9],
        ],
        [1.8, 1.5],
        COLD.slice(1, 6),
        { edge: BASALT[0] },
      );
      light.on.repaint((color, px, py) =>
        Math.abs((py - light.oy) / K - y) < 10 &&
        Math.abs((px + 0.5 - light.ox) / K - (x + dx + ((py - light.oy) / K - y) * 0.06)) < 2.1
          ? null
          : color,
      );
    }
    return;
  }
  const r = 12 + open * 9;
  const ragged = (dx: number, dy: number, size: number): boolean => {
    const a = Math.atan2(dy, dx);
    return Math.hypot(dx, dy * 1.05) < size * (0.86 + Math.abs(Math.sin(a * 4.5 + 1)) * 0.2);
  };
  pen.paint([x - 30, y - 30, x + 30, y + 30], (px, py) => (ragged(px - x, py - y, r + 2.5) ? LAVA[0] : null), INK);
  light.paint([x - 30, y - 30, x + 30, y + 30], (px, py) => {
    if (!ragged(px - x, py - y, r)) return null;
    const far = Math.hypot(px - x, py - y) / r + (noise(px + 90, py + 90, 5) - 0.5) * 0.35;
    return far < 0.45 ? LAVA[3] : far < 0.75 ? LAVA[2] : LAVA[1];
  });
  // What burns in there: a heart of coal, small and always hungry, with fire in its cracks.
  const q = 7 + open * 2.6;
  const coal: Ramp = [BASALT[0], HEART[0], HEART[0], HEART[1], HEART[2]];
  const core = light.blank();
  core
    .rock([x - q * 0.45, y - q * 0.35], [q * 0.86, q * 0.9], coal, { size: 5.5, salt: 71, edge: LAVA[4] })
    .rock([x + q * 0.55, y - q * 0.1], [q * 0.78, q * 0.86], coal, { size: 5.5, salt: 72, edge: LAVA[4] })
    .rock([x + q * 0.12, y + q * 0.55], [q * 0.72, q * 0.86], coal, { size: 5.5, salt: 73, turn: 0.1, edge: HEART[1] });
  core.on.repaint((color, px, py) => {
    const { gap } = cell((px - core.ox) / K, (py - core.oy) / K, 9, 77);
    return gap < 0.8 ? LAVA[4] : gap < 1.7 ? LAVA[2] : color;
  });
  light.add(core, LAVA[4]);
}

/** Pieces of its crust that fly off it. `t`: how far they are, from 0 to 1. */
export function shatter(pose: Required<Pose>, t: number, count = 26): Required<Pose> {
  const pen = slagPen(pose.body),
    shine = slagPen(pose.glow);
  const middle: P = [13, -50];
  for (let i = 0; i < count; i++) {
    const a = (dice(i, 1) * 1.5 - 0.95) * Math.PI * 0.75;
    const far = 20 + t * (14 + dice(i, 5) * 66);
    const at: P = [middle[0] + Math.cos(a) * far * 1.15, middle[1] + Math.sin(a) * far * 0.85 - 10 * t];
    if (at[1] > 0) continue;
    const size = 2 + dice(i, 6) ** 2 * 9;
    pen.rock(at, [size, size * 0.8], COLD, { size: size * 1.1, salt: 60 + i, square: 3, turn: dice(i, 8) });
    // The side that was inside is still red.
    shine.tube(
      [
        [at[0] - Math.cos(a) * size * 0.8, at[1] - Math.sin(a) * size * 0.6],
        [at[0] - Math.cos(a) * size * 0.3 + 1, at[1] - Math.sin(a) * size * 0.8],
      ],
      [0.8, 0.5],
      [LAVA[3]],
    );
  }
  return pose;
}

/** Behind all that is already there. */
function under(pen: Pen, what: Pen): void {
  what.on.pixels.forEach((color, i) => {
    if (color && !pen.on.pixels[i]) pen.on.pixels[i] = color;
  });
}
