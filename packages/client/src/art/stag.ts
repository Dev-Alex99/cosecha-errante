import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { shadow, type Pose } from './parts.ts';
import { noise } from './pixels.ts';
import { Pen, dice, lerp, type P } from './rock.ts';
import { along } from './sketch.ts';

// What hunger is on the hill of ice: a stag that is nothing but bones and night, with a blizzard for a mane. It looks to
// the right. Only `pnpm arte` runs it.

const { snow: SNOW, ice: ICE, locust: LOCUST, basalt: BASALT } = RAMPS;
/** What is under the snow: a night with nothing in it. */
const DUSK: Ramp = [BASALT[0], LOCUST[0], LOCUST[0], ICE[0], ICE[1]];
const FAR: Ramp = [BASALT[0], BASALT[0], LOCUST[0], LOCUST[0]];

export interface Stag {
  /** From 0 to 1: its head thrown back, its chest full and its mane on end. */
  breath?: number;
  /** From 0 to 1: how much of it is already snow in the wind, from its rump to its head. */
  gone?: number;
  up?: number;
  jaw?: number;
  lit?: number;
  eyes?: Color;
}
/** Of the drawing, of which the game sees this much. */
const K = 0.87;
export const SIZE = { width: Math.ceil(240 * K), height: Math.ceil(190 * K) };
export const FEET = { x: Math.round(112 * K), y: Math.round(168 * K) };
const stagPen = (): Pen => new Pen(SIZE.width, SIZE.height, FEET.x, FEET.y, K);

export function stag(how: Stag = {}): Required<Pose> {
  const { breath = 0, gone = 0, up = 0, jaw = 0.15, lit = 0.35, eyes = SIGNS.eye } = how;
  const pen = stagPen(),
    light = pen.blank(),
    ground = pen.blank();
  frozen(ground);
  shadow(ground.on, ground.x(0), ground.y(-1), 44 * K, 10 * K);

  const wither: P = [16 - breath * 3, -60 - up - breath * 3];
  const rump: P = [-30, -50 - up + breath * 5];
  const head: P = [lerp(47, 33, breath), lerp(-66, -86, breath) - up];
  const nape: P = [lerp(33, 24, breath), lerp(-74, -82, breath) - up];

  leg(pen, [-24, -44], [-38, -25], [-33, -10], [-30, -3], FAR);
  leg(pen, [20, -40], [29, -24], [27, -11], [30, -4], FAR);
  antler(pen, light, [head[0] + 3, head[1] - 7], 1, false, lit, breath);

  // Its back, thin, and a belly that has been empty for years.
  pen.tube([rump, [-10, -53 - up], wither], [12, 9, 14], DUSK, { edge: INK, bias: -0.1 });
  pen.ball(rump[0] + 1, rump[1] + 1, 12, 13, DUSK, { bias: -0.1 });
  pen.ball(wither[0], wither[1] + 6, 15 + breath * 3, 19 + breath * 2, DUSK, { edge: INK, bias: -0.1 });
  for (const i of [0, 1, 2, 3, 4]) {
    const x = -19 + i * 5.2,
      foot = -44 + i * 1.1 - up;
    pen.tube(
      [
        [x + 3, foot - 13],
        [x - 3, foot - 8],
        [x + 1.5, foot],
      ],
      [0.7, 1, 0.5],
      [SNOW[i > 2 ? 1 : 2]],
    );
  }
  // Snow that nobody shakes off its back, and the wind takes its tail.
  drift(pen, [rump[0] - 10, rump[1] - 9], [wither[0] - 4, wither[1] - 13], 3.6);
  hair(
    pen,
    9,
    (t) => [rump[0] - 9 + t * 3, rump[1] - 6 + t * 7],
    (t, i) => [
      [rump[0] - 21 - t * 2, rump[1] - 5 + t * 9],
      [rump[0] - 30 - dice(i, 1) * 9, rump[1] + 1 + t * 16],
    ],
    2.4,
    SNOW,
    SNOW[0],
  );

  leg(pen, [-32, -44], [-47, -25], [-41, -11], [-39, 1], DUSK);
  leg(pen, [11, -40], [17, -21], [14, -9], [16, 1], DUSK);

  mane(pen, wither, nape, breath);
  skull(pen, light, head, jaw, eyes, breath);
  antler(pen, light, [head[0] - 6, head[1] - 7], -1, true, lit, breath);
  if (breath > 0.5) inhaled(light, head, breath);
  const flakes = gone > 0 ? scatter(pen, light, gone) : [];
  pen.on.contour(INK);
  for (const [x, y, long, color] of flakes) pen.on.rect(x, y, long, 1, color);
  return { ground: ground.on, body: pen.on, glow: light.on };
}

function leg(pen: Pen, hip: P, knee: P, hock: P, foot: P, ramp: Ramp): void {
  pen
    .tube([hip, knee], [6, 2.6], ramp, { edge: INK })
    .tube([knee, hock], [2.5, 1.8], ramp, { edge: INK })
    .tube([hock, foot], [1.9, 2.1], ramp, { edge: INK })
    .ball(knee[0], knee[1], 2.7, 2.6, ramp)
    .ball(foot[0] + 1, foot[1] - 1, 3.6, 2.6, ramp === FAR ? ICE.slice(0, 3) : ICE.slice(1), { edge: INK });
}

/** Snow that has settled along a line. */
function drift(pen: Pen, from: P, to: P, much: number): void {
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    const r = much * (0.65 + dice(i, 4) * 0.6) * (1 + t * 0.7);
    pen.ball(
      lerp(from[0], to[0], t),
      lerp(from[1], to[1], t) + Math.sin(t * Math.PI) * 5,
      r * 1.3,
      r * 0.8,
      SNOW.slice(2),
    );
  }
}

/** Long locks from its neck to its knees. The wind blows from ahead of it; when it breathes in, all of it stands on end. */
function mane(pen: Pen, wither: P, nape: P, breath: number): void {
  const throat: P = [nape[0] + 6, nape[1] + 10];
  const rows = [
    {
      from: [wither[0] - 11, wither[1] - 6],
      to: [throat[0] - 1, throat[1] + 10],
      long: 40,
      many: 13,
      ramp: SNOW.slice(0, 3),
    },
    {
      from: [wither[0] - 13, wither[1] - 9],
      to: [throat[0] + 1, throat[1] + 4],
      long: 32,
      many: 14,
      ramp: SNOW.slice(0, 4),
    },
    { from: [wither[0] - 11, wither[1] - 14], to: [throat[0] + 1, throat[1] - 1], long: 24, many: 13, ramp: SNOW },
    { from: [wither[0] - 5, wither[1] - 16], to: [nape[0] + 5, nape[1] + 2], long: 16, many: 11, ramp: SNOW.slice(1) },
  ] as const;
  for (const [n, { from, to, long, many, ramp }] of rows.entries())
    hair(
      pen,
      many,
      (t) => [lerp(from[0], to[0], t), lerp(from[1], to[1], t) + Math.sin(t * Math.PI) * 2],
      (t, i) => {
        const [x, y] = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
        const far = long * (0.8 + dice(i, n + 20) * 0.45);
        const down: P = [x - 4 - dice(i, n + 30) * 8, y + far];
        // On end, away from its chest.
        const a = lerp(Math.PI * 1.02, Math.PI * 0.18, t) + (dice(i, n + 40) - 0.5) * 0.25;
        const out: P = [x + Math.cos(a) * far * 0.95 - 2, y + Math.sin(a) * far * 0.8];
        const tip: P = [lerp(down[0], out[0], breath), lerp(down[1], out[1], breath)];
        return [[lerp(x, tip[0], 0.5) + 2 * (1 - breath), lerp(y, tip[1], 0.55) - breath * 2], tip];
      },
      3.1,
      ramp,
      ramp[0],
      n + 1,
    );
}

function skull(pen: Pen, light: Pen, [x, y]: P, jaw: number, eyes: Color, breath: number): void {
  const a = lerp(0.42, -0.42, breath);
  const go = (dx: number, dy: number): P => [
    x + dx * Math.cos(a) - dy * Math.sin(a),
    y + dx * Math.sin(a) + dy * Math.cos(a),
  ];
  const open = jaw * 7;
  // The lower jaw, and teeth of ice.
  pen.tube([go(0, 4), go(9, 6 + open * 0.6), go(19, 5 + open)], [3.4, 2.4, 1.4], DUSK, { edge: INK });
  for (const dx of [9, 13, 17]) pen.tube([go(dx, 3), go(dx + 0.4, 5.5 + open * 0.5)], [1, 0.4], [SNOW[4]]);
  pen
    .tube([go(-6, -1), go(7, -3), go(22, 1)], [8, 5.6, 3.4], DUSK, { edge: INK })
    .tube([go(-5, -6), go(6, -7), go(20, -1.4)], [1.7, 1.3, 0.8], SNOW.slice(2))
    .ball(...go(21, 0), 1.1, 1, [INK]);
  // Ears, back.
  pen.tube([go(-6, -4), go(-14, -6), go(-18, -3)], [2.6, 2, 0.5], SNOW.slice(0, 4), { edge: INK });
  const [ex, ey] = go(4, -2);
  const [px, py, u] = [Math.round(light.x(ex)), Math.round(light.y(ey)), Math.round(pen.k)];
  pen.on.rect(px - 2, py - 2, 6 * u, 5 * u, BASALT[0]);
  light.on.rect(px - u, py, 4 * u, 2 * u, eyes).rect(px - u, py - u, 2 * u, u, eyes);
}

/** Bare trees of ice. */
function antler(pen: Pen, light: Pen, [x, y]: P, side: 1 | -1, near: boolean, lit: number, breath: number): void {
  const lean = -breath * 9;
  const go = (dx: number, dy: number): P => [x + side * dx + (lean * -dy) / 34, y + dy + breath * 3];
  const ramp = near ? ICE.slice(1) : ICE.slice(0, 4);
  const beam = [go(0, 0), go(26, -8), go(29, -24), go(22, -44)];
  const stick = (from: P, bend: P, tip: P, wide: number): void => {
    pen.tube([from, bend, tip], [wide, wide * 0.75, 0.35], ramp, { edge: INK });
    // The light that they keep.
    const shine = along([from, bend, tip], 1 - lit * 0.75);
    light.tube([shine, along([from, bend, tip], 1 - lit * 0.3), tip], [wide * 0.34, wide * 0.3, 0.3], [ICE[4]]);
  };
  for (const [t, dx, dy] of [
    [0.3, 6, -21],
    [0.5, 4, -15],
    [0.42, 27, -9],
    [0.66, 22, -13],
    [0.82, 11, -16],
    [0.72, -11, -17],
  ] as const) {
    const root = along(beam, t);
    stick(root, [root[0] + side * dx * 0.6, root[1] + dy * 0.3], [root[0] + side * dx * 0.8, root[1] + dy], 2.4);
  }
  pen.tube(beam, [3.6, 3, 0.5], ramp, { edge: INK });
  light.tube([along(beam, 0.72), along(beam, 0.88), beam[3]], [0.8, 0.7, 0.3], [ICE[4]]);
  // What drips from them never gets to fall.
  for (const [t, long] of [
    [0.35, 6],
    [0.48, 9],
    [0.6, 6],
  ] as const) {
    const root = along(beam, t);
    pen.tube(
      [
        [root[0], root[1] + 2],
        [root[0], root[1] + 2 + long],
      ],
      [1.1, 0.3],
      ICE.slice(3),
    );
  }
}

/** The ground freezes where it stands. */
function frozen(ground: Pen): void {
  ground.paint([-62, -20, 62, 20], (x, y) => {
    const a = Math.atan2(y * 3, x);
    const far =
      Math.hypot(x / 54, y / 14.5) + (noise(x + 100, y * 2 + 100, 9) - 0.5) * 0.34 + Math.abs(Math.sin(a * 8)) * 0.08;
    if (far > 1) return null;
    return far > 0.92 ? SNOW[4] : far > 0.7 ? ICE[3] : noise(x + 300, y * 2 + 60, 5) > 0.55 ? ICE[3] : ICE[2];
  });
}

/** All the cold around goes into its mouth. */
function inhaled(light: Pen, [x, y]: P, breath: number): void {
  const mouth: P = [x + 23, y - 5];
  for (let i = 0; i < 11; i++) {
    const a = (-0.8 + (i / 10) * 1.35) * Math.PI * 0.6;
    const near = 5 + dice(i, 51) * 16,
      far = near + 9 + dice(i, 52) * 20 * breath;
    // Not straight: it turns on its way in.
    const go = (r: number): P => {
      const turn = a + r * 0.021;
      return [mouth[0] + Math.cos(turn) * r, mouth[1] + Math.sin(turn) * r * 0.85];
    };
    light.tube([go(near), go((near + far) / 2), go(far)], [1.1, 0.8, 0.4], [i % 3 ? ICE[4] : ICE[3]]);
  }
  light.ball(mouth[0], mouth[1], 3.4, 2.8, [ICE[3]]).ball(mouth[0], mouth[1], 2, 1.6, [ICE[4]]);
}

/** The wind takes it, from its rump to its head. Its antlers and its eyes are the last to go. Says where its snow is. */
function scatter(pen: Pen, light: Pen, gone: number): (readonly [x: number, y: number, long: number, color: Color])[] {
  const loose: (readonly [number, number, Color, number])[] = [];
  const { on } = pen;
  const edge = (x: number, y: number): number =>
    (x + 60) / 125 + (noise(x + 80, y + 80, 11) - 0.5) * 0.55 + (noise(x + 30, y + 10, 3) - 0.5) * 0.25;
  on.repaint((color, px, py) => {
    const [x, y] = [(px - pen.ox) / pen.k, (py - pen.oy) / pen.k];
    if (y < -84 && x > 5) return color;
    const e = edge(x, y);
    if (e > gone) return e < gone + 0.06 && color !== INK ? SNOW[4] : color;
    if (dice(px, py, 90) < 0.24) loose.push([px, py, color, gone - e]);
    light.on.pixels[py * on.width + px] = null;
    return null;
  });
  return loose.map(([px, py, color, far], i) => {
    // In ribbons, as the wind turns, and paler the further they get.
    const away = far * 74 + dice(i, 91) * 22;
    const long = 1 + Math.floor(dice(i, 92) ** 2 * 9);
    const own = SNOW.indexOf(color as (typeof SNOW)[number]);
    const pale =
      own >= 0 ? SNOW[Math.min(4, own + 1)] : dice(i, 93) < 0.35 ? ICE[1] : SNOW[1 + Math.floor(dice(i, 93) * 4)];
    return [px - away, py - Math.sin(away * 0.075 + py * 0.02) * 13 + away * 0.05, long, pale] as const;
  });
}

/** Locks along a line, each one from its root to where `to` says. The first ones are covered by the last. */
function hair(
  pen: Pen,
  count: number,
  root: (t: number, i: number) => P,
  to: (t: number, i: number) => readonly [P, P],
  wide: number,
  ramp: Ramp,
  edge: Color,
  salt = 0,
): void {
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    pen.tube([root(t, i), ...to(t, i)], [wide * (0.8 + dice(i, 3) * 0.5), wide * 0.7, 0.35], ramp, {
      edge,
      bias: (dice(i, 9 + salt) - 0.5) * 0.3 + (dice(i >> 1, 60 + salt) - 0.5) * 0.4,
    });
  }
}

/** All that is seen of it in the storm: snow that turns around where it is. `turn`: from 0 to 1, and it starts again. */
export function flurry(turn: number, dense = 1): Pose {
  const { on } = stagPen();
  for (let i = 0; i < 90 * dense; i++) {
    const high = dice(i, 5),
      far = 16 + dice(i, 6) * 22 + high * 12,
      a = (turn + dice(i, 7)) * Math.PI * 2;
    const x = FEET.x + Math.cos(a) * far,
      y = FEET.y - high * 70 + Math.sin(a) * far * 0.32;
    const long = 1 + Math.floor(Math.abs(Math.sin(a)) * (2 + dice(i, 8) * 6));
    on.rect(Math.round(x - long / 2), Math.round(y), long, 1, SNOW[1 + Math.floor(dice(i, 9) * 4)]);
  }
  return { body: on };
}
