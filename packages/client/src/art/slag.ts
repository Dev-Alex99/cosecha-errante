import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { shadow, wave, type Halves } from './parts.ts';
import { noise } from './pixels.ts';
import { Pen, cell, clamp, dice, lerp, type P } from './rock.ts';

// The colossus of slag: under a crust of ash, cold, there is a fire that never went out. One of its arms is a hammer. It
// looks to the right. Only `pnpm arte` runs it.

const { basalt: BASALT, ash: ASH, lava: LAVA, heart: HEART } = RAMPS;
/**
 * Its crust, cold, and when a chilli has got it red. Cold it is pale, as what has burnt to the end: with the greys of
 * the ground of the volcano it was lost in it.
 */
export const COLD: Ramp = [BASALT[2], ASH[0], ASH[1], ASH[3], ASH[4], RAMPS.linen[3], RAMPS.linen[4]];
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
  /** How far into its two steps it is, from 0 to 1. Without it, it stands still. */
  step?: number;
  /** From 0 to 1: the other hand, from the ground to ahead of its head. */
  claw?: number;
  /** How far the smoke of its chimneys and what beats in its cracks are, in turns: both go on and on. */
  smoke?: number;
  flow?: number;
  /** From 0 to 1: how much lava its chimneys throw. */
  vent?: number;
  /** From 0 to 1: its fire goes out from the feet up, and its rock turns pale. */
  cool?: number;
}
/** Of the drawing, of which the game sees this much. */
const K = 0.88;
export const SIZE = { width: Math.ceil(250 * K), height: Math.ceil(210 * K) };
export const FEET = { x: Math.round(118 * K), y: Math.round(190 * K) };
export const slagPen = (on?: Pen['on']): Pen => new Pen(SIZE.width, SIZE.height, FEET.x, FEET.y, K, on);

interface Block {
  salt?: number;
  cell?: number;
  bias?: number;
  turn?: number;
  square?: number;
  /** Of the other side: darker. */
  far?: boolean;
  /** How much fire there is in its cracks, from 0 to 1, or how much at each point of the drawing. */
  hot?: number | ((x: number, y: number) => number);
}

/** Its smoke goes apart, behind it: the same one is good for many of its poses. */
export type Whole = Required<Halves>;

export function colossus(how: Slag = {}): Whole {
  const { heat = 0, arm = 0, strike = 0, open = 0, up = 0, lean = 0, eyes = SIGNS.eye, jaw = 0 } = how;
  const { step, claw = 0, smoke: rises = 0, flow = 0, vent = 0, cool = 0 } = how;
  /** Of each foot: how far ahead it is, and how high. The one that lifts is the one that goes forward. */
  const foot = (from: number): P =>
    step === undefined ? [0, 0] : [wave(step + from + 0.25) * 8, -Math.max(0, wave(step + from)) * 8];
  const [near, away] = [foot(0), foot(0.5)];
  /** Up to there its fire has gone out. */
  const dead = lerp(6, -130, cool);
  const pen = slagPen();
  const light = pen.blank(),
    ground = pen.blank();
  shadow(ground.on, ground.x(-4), ground.y(-2), 58 * K, 15 * K);

  /** A block of its body. What is painted later covers what shone there. */
  const block = (
    at: P,
    size: P,
    { salt = 1, cell: facet = 8, bias = 0, turn = 0, square = 2.5, far = false, hot = 0 }: Block = {},
  ): void => {
    /** What shines on it, by its place. */
    const shine = new Map<number, Color>();
    const w = pen.on.width;
    const h = heat;
    const heatOf = typeof hot === 'number' ? () => hot : hot;
    const ramp = rampOf(h);
    const rock = pen.facets(at, size, far ? ramp.slice(0, -2) : ramp, {
      size: facet * (h > 0.5 ? 1.25 : h > 0.35 ? 1.2 : 1),
      salt,
      turn,
      square,
      bias: bias - (far ? 0.25 : 0),
      seam: ({ x, y, lx, ly }, gap) => {
        const warm = noise(lx + 200, ly + 200 + salt * 31, 13);
        let wide = 0.55 + h * 0.85;
        if (cool > 0 && y > dead) return gap < 0.7 ? BASALT[y < dead + 7 ? 3 : 1] : null;
        // Red hot, what is close to a seam glows too.
        if (h > 0.5 && gap >= wide) return gap < 2.6 ? LAVA[2] : gap < 3.4 ? LAVA[1] : null;
        // Few cracks have fire in them, and they are wide: where it hits from and where it can be hurt. The rest of the
        // seams only part one stone from the next, so that its limbs are told from each other.
        const near = h > 0.35 && h <= 0.5 ? heatOf(x, y) : 1;
        if (near < 0.3) return gap > 0.6 ? null : warm > 0.62 ? LAVA[0] : BASALT[0];
        if (near < 1) wide *= near;
        else if (h > 0.35 && h <= 0.5) wide *= 1.45;
        if (gap > wide) return null;
        // Cold, only deep down there is something red here and there.
        if (h < 0.3) return warm > 0.66 ? (warm > 0.74 ? LAVA[1] : LAVA[0]) : BASALT[0];
        // What beats in them goes down to its fists. Only what shines changes: the rock under it is the same one.
        const beat = wave((y - Math.abs(x) * 0.4) / 44 - flow);
        const at = Math.floor(pen.y(y)) * w + Math.floor(pen.x(x));
        // Nothing shines as much as its heart, once it is in the open.
        const most = open > 0 ? 3 : 4;
        shine.set(at, gap < wide * (0.42 + beat * 0.4) ? LAVA[most] : beat < -0.45 ? LAVA[2] : LAVA[3]);
        return LAVA[2];
      },
    });
    for (const [i, color] of rock.colors.entries())
      if ((h > 0.5 && color === LAVA[2]) || (h < 0.3 && color === LAVA[1])) shine.set(rock.places[i], color);
    pen.on.lay(rock, INK);
    // Neither does it shine on the line that parts it from what is behind.
    for (const i of rock.places) for (const near of [i, i - 1, i + 1, i - w, i + w]) light.on.pixels[near] = null;
    for (const [i, color] of shine) light.on.pixels[i] = color;
  };
  /** Ash that has settled on what looks up. */
  const settled = (at: P, size: P, much: number, salt: number): void => {
    if (heat > 0.35) return;
    pen.paint([at[0] - size[0], at[1] - size[1] - 3, at[0] + size[0], at[1] + size[1]], (x, y) => {
      const u = (x - at[0]) / size[0];
      if (Math.abs(u) > 0.93) return null;
      const top = at[1] - size[1] * (1 - Math.abs(u) ** 2.5) ** (1 / 2.5);
      const deep = much * (0.5 + noise(x - at[0] + 60 + salt * 17, 40, 5) * 1.1) * Math.sqrt(1 - u * u);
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
    // Smoke that leans back, thicker the more it burns. Each puff takes the place of the one over it.
    if (cool < 1) {
      const thick = heat > 0.4 || open > 0;
      const much = thick ? 6 : 4;
      for (let i = much - 1; i >= 0; i--) {
        const t = (i + ((((rises + x * 0.013) % 1) + 1) % 1)) / much;
        const [sx, sy] = [tip - 2 - t * 19 - Math.sin(t * 9 + x) * 2.6, top - 2 - t * (thick ? 30 : 22)];
        const size = (1.5 + t * 5) * (wide / 6.4) * (t > 0.8 ? (1 - t) * 5 : 1) * (1 - cool * 0.6);
        if (size > 0.5)
          smoke.ball(sx, sy, size, size * 0.84, thick ? [BASALT[2], ASH[0], ASH[1]] : [ASH[1], ASH[2], ASH[3]]);
      }
    }
    // Lava that goes up and falls to both sides.
    if (vent > 0)
      for (let i = 0; i < 14; i++) {
        const t = (dice(i, x + 40) + rises) % 1;
        const side = (dice(i, x + 41) - 0.5) * 2;
        const size = (1 - t) * 3.4 * (wide / 6.4) + 0.7;
        light.ball(tip + side * t * 26 * vent, top - Math.sin(t * Math.PI * 0.85) * 34 * vent, size, size, [
          LAVA[t < 0.35 ? 4 : t < 0.7 ? 3 : 2],
        ]);
      }
    if (cool < 0.9) light.ball(tip, top + 0.5, wide * 0.6, wide * 0.26, [heat > 0.4 || open > 0 ? LAVA[4] : LAVA[1]]);
  };

  /** In whole pixels: what is only moved by them is the same picture. */
  const whole = (at: number): number => Math.round(at * K) / K;
  const body: P = [
    whole(-2 + lean * 6 + wave((step ?? 0) + 0.1) * 1.5),
    whole(-54 - up - Math.abs(wave(step ?? 0)) * 2.5),
  ];
  // The arm and the leg of the other side.
  block([17 + away[0], -13 + away[1]], [12, 14], { salt: 11, far: true });
  block([body[0] + 30, body[1] - 4], [11, 11], { salt: 12, far: true });
  const elbow: P = [body[0] + 45 + arm * 2 + claw * 5 - away[0] * 0.5, body[1] + 12 - claw * 14];
  block([lerp(body[0] + 32, elbow[0], 0.7), lerp(body[1], elbow[1], 0.7)], [9, 12], {
    salt: 13,
    far: true,
    turn: -0.08 - claw * 0.1,
  });
  /** From its elbow, that far down the arm and to its side. */
  const swing = claw * -2.3 - away[0] * 0.03;
  const down = (long: number, aside: number): P => [
    elbow[0] + 2 + aside * Math.cos(swing) - long * Math.sin(swing),
    elbow[1] + long * Math.cos(swing) + aside * Math.sin(swing),
  ];
  block(down(18, 0), [10, 15], { salt: 14, far: true, turn: 0.02 + swing / Math.PI / 2, hot: 0.5 });
  for (const [i, aside] of [-7, 0, 7].entries())
    pen.tube(
      [down(30, aside * 0.8), down(39 + (i % 2) + claw * 3, aside * (1.2 + claw * 0.5))],
      [3.2, 1.6],
      COLD.slice(0, 4),
      {
        edge: INK,
      },
    );

  chimney(body[0] - 27, body[1] - 14, 24, 6, -7);
  chimney(body[0] + 11, body[1] - 20, 23, 5.4, 4);
  chimney(body[0] - 14, body[1] - 20, 36, 7.2, -4);
  chimney(body[0] - 1, body[1] - 20, 30, 6.4, 1);

  // Its bulk, wider at the shoulders.
  const hole: P = [body[0] + 13, body[1] + 6];
  const chest = (x: number, y: number): number => clamp(1.75 - Math.hypot(x - hole[0], y - hole[1]) / 17);
  block([body[0] + 2, body[1] + 24], [23, 17], { salt: 3, bias: -0.16, hot: chest });
  block(body, [36, 29], { salt: 2, cell: 10, hot: chest });
  settled(body, [36, 29], 5, 3);
  bars(pen, light, hole, heat);
  // Out, it is one more hole in the rock.
  if (open > 0) heart(cool < 1 ? light : pen, hole, open, cool);

  // The head has no neck: a lump ahead of the shoulders, with a brow. It is what has to be found first.
  const head: P = [body[0] + 33 + lean * 5, body[1] - 15 + lean * 5];
  block([head[0] + 2, head[1] + 13 + jaw * 6], [14, 8], { salt: 21, cell: 7, bias: -0.2, hot: 0.5 });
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

  block([-15 + near[0], -14 + near[1]], [15, 15], { salt: 5, cell: 9 });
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
  // On its way it drags it.
  const fist = between(
    [shoulder[0] - 13 - near[0] * 0.7, -20 + away[1] * 0.35],
    [shoulder[0] + 8, shoulder[1] - 60],
    [shoulder[0] + 46, -19],
  );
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
    block(fist, [25, 19], { salt: 33, cell: 11, square: 4, turn, hot: 0.75 });
    // The edge that lands: knuckles as big as a head.
    for (const [i, dx] of [-15, 0, 15].entries())
      block(onFist(dx, 13), [8.6, 7.4], { salt: 40 + i, cell: 8, square: 3, turn, bias: -0.08, hot: 1 });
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
  return { ground: ground.on, legs: smoke.on, body: pen.on, glow: cool < 1 ? light.on : pen.blank().on };
}

/** The furnace of its chest, shut: only a glimmer between bars. */
function bars(pen: Pen, light: Pen, [x, y]: P, heat: number): void {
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
}

/** Open: a heart that burns, over where the bars were. Without its fire, only coal. */
function heart(on: Pen, [x, y]: P, open: number, cool: number): void {
  const out = cool >= 1;
  const r = 12 + open * 9;
  const ragged = (dx: number, dy: number, size: number): boolean => {
    const a = Math.atan2(dy, dx);
    return Math.hypot(dx, dy * 1.05) < size * (0.86 + Math.abs(Math.sin(a * 4.5 + 1)) * 0.2);
  };
  const box = [x - 30, y - 30, x + 30, y + 30] as const;
  on.paint(box, (px, py) => (ragged(px - x, py - y, r + 2.5) ? (out ? BASALT[1] : LAVA[0]) : null), INK);
  on.paint(box, (px, py) => {
    if (!ragged(px - x, py - y, r)) return null;
    const far = Math.hypot(px - x, py - y) / r + (noise(px + 90, py + 90, 5) - 0.5) * 0.35 + cool * 0.6;
    return out ? BASALT[0] : far < 0.72 ? LAVA[4] : far < 0.92 ? LAVA[3] : far < 1.14 ? LAVA[2] : LAVA[1];
  });
  // What burns in there: a heart of coal, small and always hungry, with fire in its cracks.
  const q = 7 + open * 2.6;
  const coal: Ramp = out
    ? [BASALT[0], BASALT[1], BASALT[1], BASALT[2], BASALT[3]]
    : [BASALT[0], HEART[0], HEART[0], HEART[1], HEART[2]];
  const edge = out ? BASALT[2] : LAVA[4];
  const core = on.blank();
  core
    .rock([x - q * 0.45, y - q * 0.35], [q * 0.86, q * 0.9], coal, { size: 5.5, salt: 71, edge })
    .rock([x + q * 0.55, y - q * 0.1], [q * 0.78, q * 0.86], coal, { size: 5.5, salt: 72, edge })
    .rock([x + q * 0.12, y + q * 0.55], [q * 0.72, q * 0.86], coal, { size: 5.5, salt: 73, turn: 0.1, edge: coal[3] });
  if (!out)
    core.on.repaint((color, px, py) => {
      const { gap } = cell((px - core.ox) / K - x, (py - core.oy) / K - y, 9, 77);
      return gap < 0.8 ? LAVA[4] : gap < 1.7 ? LAVA[2] : color;
    });
  on.add(core, edge);
}
