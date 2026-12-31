import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { shadow, type Halves } from './parts.ts';
import { clamp, dice, lerp, type P, type Pen } from './rock.ts';
import { along } from './sketch.ts';
import { K, LOCKS, SIZE, dissolve, exhaled, frozen, inhaled, stagPen, whirl, type Flake } from './stag-snow.ts';

// What hunger is on the hill of ice: a stag that is nothing but bones and night, with a blizzard for a mane and, behind its
// ribs, the last summer that it ate. It looks to the right. Only `pnpm arte` runs it.

const { snow: SNOW, ice: ICE, locust: LOCUST, basalt: BASALT, corn: CORN } = RAMPS;
/** What is under the snow: a night with nothing in it, with the cold on its edges. */
const DUSK: Ramp = [BASALT[0], LOCUST[0], LOCUST[0], ICE[0], ICE[1]];
const FAR: Ramp = [BASALT[0], BASALT[0], LOCUST[0], LOCUST[0]];
export interface Stag {
  /** Turns of what is always moving: its mane, what drips from it and what it breathes. */
  turn?: number;
  /** Turns of its four steps, or null if it stands. */
  step?: number | null;
  /** How high its body is, and how much of it goes ahead. */
  up?: number;
  lean?: number;
  /** From 0 to 1: on its hind legs. */
  rears?: number;
  /** From 0 to 1: on its knees. */
  kneels?: number;
  /** Where its head is, from where it always is, and how much it looks up, in turns. */
  head?: P;
  looks?: number;
  jaw?: number;
  /** Where the wind takes its mane: -1 is back over its body, 0 is nowhere and 1, into its mouth. */
  wind?: number;
  /** From 0 to 1: how much of its mane is left. */
  mane?: number;
  /** From 0 to 1: how much of the summer in it is seen. */
  gold?: number;
  /** From 0 to 1: what shines in its antlers, from their tips down. */
  lit?: number;
  eyes?: Color;
  /** From 0 to 1: what goes into its mouth, and what comes out of it. */
  inhales?: number;
  exhales?: number;
  /** What it breathes in is what there is in the store. */
  isFood?: boolean;
  /** From 0 to 1: how much of it is snow in the wind, from the ground up. */
  gone?: number;
  /** Without its antlers. */
  bare?: true;
}
export type Whole = Required<Halves>;
export { FEET, SIZE } from './stag-snow.ts';

/** Its joints where they are, once it has reared and leant. */
interface Joints {
  hip: P;
  wither: P;
  chest: P;
  shoulder: P;
  nape: P;
  head: P;
  /** Any point of its body. */
  go: (x: number, y: number) => P;
}
const HIP: P = [-29, -50];
function joints({ up = 0, lean = 0, rears = 0, kneels = 0, head = [0, 0] }: Stag): Joints {
  const a = -rears * 0.72 + lean * 0.12 + kneels * 0.16;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const go = (x: number, y: number): P => {
    const [dx, dy] = [x - HIP[0], y - HIP[1]];
    return [HIP[0] + dx * c - dy * s + lean * 4, HIP[1] + dx * s + dy * c - up + kneels * 9 + rears * 5];
  };
  return {
    hip: go(...HIP),
    wither: go(14, -63),
    chest: go(17, -50),
    shoulder: go(15, -45),
    nape: go(33 + head[0] * 0.75, -76 + head[1] * 0.8),
    head: go(46 + head[0], -72 + head[1]),
    go,
  };
}

export function stag(how: Stag = {}): Whole {
  const {
    turn = 0,
    mane = 1,
    wind = -0.75,
    gold = 0.3,
    lit = 0.35,
    gone = 0,
    inhales = 0,
    exhales = 0,
    isFood,
    rears = 0,
  } = how;
  const back = stagPen(),
    front = stagPen(),
    light = stagPen(),
    ground = stagPen();
  frozen(ground);
  shadow(ground.on, ground.x(-rears * 8), ground.y(-1), (44 - rears * 10) * K, 10 * K);
  const at = joints(how);

  legs(back, how, at, true);
  torso(back, light, at, gold, turn);
  tail(back, at.hip, wind, turn);
  legs(back, how, at, false);
  back.on.contour(INK);

  if (!how.bare) antler(front, light, how, at.head, 1, lit);
  neck(front, at);
  const flakes = mane > 0 ? blizzard(front, at, wind, mane, turn) : [];
  skull(front, light, how, at.head);
  if (!how.bare) antler(front, light, how, at.head, -1, lit);
  // What is behind its mane and its head does not shine through them.
  front.on.each((_color, _x, _y, i) => {
    const behind = light.on.colorAt(i);
    if (behind && isGold(behind)) light.on.set(i, null);
  });
  const mouth = turned(at.head, tilt(how))(24, 3 + (how.jaw ?? 0) * 4);
  if (inhales > 0) inhaled(light, { mouth, much: inhales, turn, isFood });
  if (exhales > 0) exhaled(light, { mouth, much: exhales, turn });
  if (gone > 0) {
    flakes.push(...dissolve(back, front, light, gone, turn));
    whirl(back, turn, Math.min(1, 0.42 + gone * 0.8), lerp(-13, at.chest[0] - 6, clamp(rears * 2)));
  }
  front.on.contour(INK);
  for (const [x, y, long, color] of flakes) front.on.rect(x, y, long, 1, color);
  return { ground: ground.on, legs: back.on, body: front.on, glow: light.on };
}
const isGold = (color: Color | null): boolean => (CORN as readonly (Color | null)[]).includes(color);

/** One leg from its joint to its hoof: the front ones bend ahead, and the hind ones back. */
function leg(pen: Pen, from: P, hoof: P, hind: boolean, bend: number, ramp: Ramp): void {
  const go = (t: number, aside: number): P => [lerp(from[0], hoof[0], t) + aside, lerp(from[1], hoof[1], t)];
  const knee = hind ? go(0.34, 5 + bend * 5) : go(0.46, 3 + bend * 9),
    hock = hind ? go(0.66, -7 - bend * 5) : go(0.78, -1.5 + bend * 2);
  pen
    .tube([from, knee], [hind ? 9 : 7, 3.8], ramp, { edge: INK })
    .tube([knee, hock], [3.6, 2.2], ramp, { edge: INK })
    .tube([hock, hoof], [2.1, 2.2], ramp, { edge: INK })
    .ball(...hock, 2.8, 2.6, ramp)
    .ball(hoof[0] + 1.2, hoof[1] - 1.4, 4, 3, ramp === FAR ? ICE.slice(0, 2) : ICE.slice(1), { edge: INK });
  if (!hind) pen.ball(...knee, 3, 2.8, ramp);
}

/** Where a hoof is at that moment of its turn: most of it on the ground, going back, and the rest in the air. */
function gait(turn: number, stride: number): { x: number; y: number; bend: number } {
  const t = ((turn % 1) + 1) % 1,
    DOWN = 0.6;
  if (t < DOWN) return { x: lerp(stride, -stride, t / DOWN), y: 0, bend: 0 };
  const air = (t - DOWN) / (1 - DOWN),
    high = Math.sin(air * Math.PI);
  return { x: lerp(-stride, stride, air * air * (3 - 2 * air)), y: -high * 9, bend: high };
}

function legs(pen: Pen, { step = null, rears = 0, kneels = 0, lean = 0 }: Stag, at: Joints, isFar: boolean): void {
  const ramp = isFar ? FAR : DUSK,
    depth = isFar ? -4 : 0;
  // Each of the four at its own time, one side after the other.
  const [hindTurn, foreTurn] = isFar ? [0.5, 0.75] : [0, 0.25];
  const hind = step === null ? { x: isFar ? 7 : -5, y: 0, bend: 0 } : gait(step + hindTurn, 11),
    fore = step === null ? { x: isFar ? 11 : -3, y: 0, bend: 0 } : gait(step + foreTurn, 11);
  const root = at.go(isFar ? -24 : -30, -46);
  leg(
    pen,
    root,
    [-33 + hind.x + rears * 6 + (isFar ? 3 : 0), hind.y + depth],
    true,
    hind.bend + rears * 0.7 + kneels * 0.6,
    ramp,
  );
  const shoulder = at.go(isFar ? 21 : 13, -44);
  const down: P = [16 + fore.x + lean * 5 + (isFar ? 4 : 0), fore.y + depth];
  // In the air, with its hooves ahead of its chest; or folded under it.
  const pawing: P = [shoulder[0] + (isFar ? 25 : 17), shoulder[1] + (isFar ? 8 : 20)];
  const folded: P = [shoulder[0] - 14, depth];
  const hoof: P = [
    lerp(lerp(down[0], pawing[0], rears), folded[0], kneels),
    lerp(lerp(down[1], pawing[1], rears), folded[1], kneels),
  ];
  leg(pen, shoulder, hoof, false, fore.bend + rears * 1.1 + kneels * 1.6, ramp);
}

/** Its back, thin, a belly that has been empty for years and, inside, what it cannot digest. */
function torso(pen: Pen, light: Pen, at: Joints, gold: number, turn: number): void {
  const { go, hip, wither, chest } = at;
  pen
    .tube([hip, go(-9, -55), wither], [11, 7.5, 12], DUSK, { edge: INK })
    .ball(hip[0], hip[1] + 1, 12, 13, DUSK)
    .ball(chest[0] - 1, chest[1] - 3, 13, 17, DUSK, { edge: INK })
    .ball(...go(-1, -53), 17, 14, DUSK, { bias: -0.15, turn: -0.03 });
  // The cage: from its chest to its waist, each rib shorter.
  const RIBS = 5;
  const rib = (i: number): readonly P[] => {
    const x = 12 - i * 6.8,
      long = 27 - Math.abs(i - 1) * 2.6 - i * 1.2;
    return [go(x + 2, -65 + i), go(x - 5, -54), go(x + 3, -65 + long)];
  };
  // A hollow with a night inside, and in it, what shines.
  pen.ball(...go(-2, -52.5), 16, 12, [BASALT[0]], { turn: -0.03 });
  const inside = stagPen(),
    beat = 1 + Math.sin(turn * Math.PI * 2) * 0.05;
  const [mx, my] = go(-2.5, -51.5);
  const wide = (3.6 + gold * 10) * beat,
    high = (3 + gold * 7.4) * beat;
  inside.ball(mx, my, wide, high, [CORN[2]]).ball(mx, my, wide * 0.8, high * 0.8, [CORN[3]]);
  const bones = stagPen();
  for (let i = 0; i < RIBS; i++) bones.tube(rib(i), [1.3, 1.2, 0.7], gold > 0.55 ? [LOCUST[0]] : [SNOW[0], SNOW[1]]);
  bones.tube([go(15, -66), go(-2, -66), go(-20, -60)], [1.5, 1.6, 1.2], [SNOW[0], SNOW[1]]);
  inside.ball(mx, my, wide * 0.5, high * 0.56, [CORN[4]]);
  // Its ribs are dark against it, and its light goes through those that are in front of the middle.
  inside.on.repaint((color, x, y) => {
    const i = y * SIZE.width + x;
    if (pen.on.colorAt(i) !== BASALT[0]) return null;
    return !bones.on.colorAt(i) ? color : gold > 0.55 && color === CORN[4] ? CORN[1] : null;
  });
  light.add(inside);
  pen.add(bones);
  // Snow that nobody shakes off its back.
  for (let i = 0; i <= 8; i++) {
    const t = i / 8,
      r = 2.6 + dice(i, 4) * 2.2;
    const [x, y] = go(lerp(-36, 6, t), lerp(-61, -73, t) + Math.sin(t * Math.PI) * 9);
    pen.ball(x, y, r * 1.5, r * 0.8, SNOW.slice(1));
  }
}

function tail(pen: Pen, [x, y]: P, wind: number, turn: number): void {
  for (const i of [0, 1, 2, 3, 4]) {
    const sway = Math.sin((turn + i * 0.16) * Math.PI * 2) * 3;
    const back = -wind * (12 + i * 2.4);
    pen.tube(
      [
        [x - 8, y - 6 + i * 1.6],
        [x - 15 - back * 0.5, y - 7 + i * 3 + sway * 0.4],
        [x - 17 - back - (i % 2) * 4, y - 2 + i * 4.6 + sway],
      ],
      [2.8, 2.6, 0.4],
      LOCKS[i % 2 ? 2 : 1],
    );
  }
}

function neck(pen: Pen, { wither, chest, nape, head }: Joints): void {
  pen.tube(
    [[chest[0], chest[1] - 6], [wither[0] + 9, wither[1] - 2], nape, [head[0] - 3, head[1] + 1]],
    [13, 10, 6.5],
    DUSK,
    { edge: INK },
  );
}

/**
 * Its mane: three layers of long locks from its neck. The wind takes it over its back, and into its mouth when it breathes in;
 * without wind it hangs. Each lock waves after the one before, so that the wave goes along it.
 */
function blizzard(pen: Pen, { wither, nape, chest, head }: Joints, wind: number, much: number, turn: number): Flake[] {
  const flakes: Flake[] = [];
  const layers = [
    // Under its throat and over its chest.
    { from: [nape[0] + 5, nape[1] + 9], to: [chest[0] + 6, chest[1] - 4], long: 34, many: 8, wide: 5.4 },
    { from: [nape[0] - 1, nape[1] + 2], to: [wither[0] - 1, wither[1] + 4], long: 46, many: 9, wide: 5.6 },
    { from: [nape[0] - 1, nape[1] - 5], to: [wither[0] - 5, wither[1] - 7], long: 44, many: 8, wide: 4.6 },
  ] as const;
  const limp = 1 - Math.min(1, Math.abs(wind));
  for (const [n, { from, to, long, many, wide }] of layers.entries()) {
    const ramp = LOCKS[n];
    for (let i = 0; i < many; i++) {
      const t = i / (many - 1);
      const root: P = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
      const far = long * much * (0.8 + dice(i, n + 20) * 0.42);
      const wave = Math.sin((turn - i * 0.13 - n * 0.21) * Math.PI * 2);
      // Down, back over its body, or all of it towards its mouth.
      const hangs: P = [root[0] - 3 - t * 3 + wave * 1.5, root[1] + far * 0.95];
      const flies: P = [root[0] - far * (0.86 + n * 0.12), root[1] + far * (0.62 - n * 0.42 + t * 0.12) + wave * 5];
      const mouth: P = [head[0] + 14, head[1] + 3 + (t - 0.5) * 12];
      const sucked: P = [
        lerp(root[0], mouth[0], 0.62) + wave * 2,
        lerp(root[1], mouth[1], 0.62) + (n - 1) * -9 + wave * 3 + t * 10,
      ];
      const goal = wind < 0 ? flies : sucked,
        w = 1 - limp;
      const tip: P = [lerp(hangs[0], goal[0], w), lerp(hangs[1], goal[1], w)];
      // The middle of it is ahead of its tip, or behind.
      const curl = Math.sin((turn - i * 0.13 - n * 0.21 + 0.25) * Math.PI * 2) * 3;
      const middle: P = [lerp(root[0], tip[0], 0.5) + limp * 2, lerp(root[1], tip[1], 0.45) - w * 5 + curl * w];
      const r = wide * (0.8 + dice(i, n + 3) * 0.4) * (0.45 + much * 0.55);
      pen.tube([root, middle, tip], [r * 0.9, r, r * 0.55, 0.4], ramp, {
        bias: (dice(i, n + 60) - 0.5) * 0.35,
        ...(i === 0 ? { edge: ramp[0] } : {}),
      });
      // Some of its tips come apart, and go on with the wind.
      if (w < 0.4 || i % 2 === n % 2) continue;
      const gone = (dice(i, n + 80) + turn) % 1,
        fly = 4 + gone * 26 * w * much;
      const [dx, dy] = [tip[0] - middle[0], tip[1] - middle[1]],
        size = Math.hypot(dx, dy) || 1;
      const x = tip[0] + (dx / size) * fly,
        y = tip[1] + (dy / size) * fly * 0.6;
      flakes.push([Math.round(pen.x(x)), Math.round(pen.y(y)), 2 + Math.floor((1 - gone) * 4), LOCKS[2][1 + (i % 3)]]);
    }
  }
  return flakes;
}

const turned = ([x, y]: P, a: number): ((dx: number, dy: number) => P) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (dx, dy) => [x + dx * c - dy * s, y + dx * s + dy * c];
};
/** Its head looks a bit down when it is at ease. */
const tilt = ({ looks = 0 }: Stag): number => 0.42 - looks * Math.PI * 2;

function skull(pen: Pen, light: Pen, how: Stag, at: P): void {
  const { jaw = 0.12, eyes = SIGNS.eye } = how;
  const go = turned(at, tilt(how));
  const drop = jaw * 9;
  // Its lower jaw, a throat that gives no light and teeth of ice.
  pen.tube([go(-1, 3), go(9, 6 + drop * 0.7), go(20, 4 + drop)], [3.6, 2.6, 1.5], DUSK, { edge: INK });
  if (jaw > 0.3) pen.poly([go(4, 2), go(20, 2), go(18, 3 + drop), go(9, 4 + drop * 0.7)], BASALT[0]);
  for (const [i, dx] of [9, 13, 17, 20].entries()) {
    pen.tube([go(dx, 2.4), go(dx + 0.3, 4 + drop * 0.42)], [1.2, 0.4], [SNOW[4]]);
    if (jaw > 0.5 && i < 3) pen.tube([go(dx + 1, 5 + drop * 0.86), go(dx + 1.6, 3 + drop * 0.5)], [1, 0.4], [SNOW[3]]);
  }
  pen
    .tube([go(-7, -1), go(7, -3), go(23, 0.6)], [8.4, 6, 3.6], DUSK, { edge: INK })
    // The bone of its face, where the frost has settled.
    .tube([go(-4, -6.6), go(7, -7.4), go(21, -2)], [1.6, 1.5, 0.9], SNOW.slice(1))
    .ball(...go(22, 0), 1.2, 1, [INK])
    .tube([go(-6, -3), go(-14, -4), go(-19, 0)], [2.8, 2.4, 0.5], DUSK, { edge: INK });
  const [ex, ey] = go(4.5, -2);
  const [px, py] = [Math.round(light.x(ex)), Math.round(light.y(ey))];
  pen.on.rect(px - 3, py - 2, 7, 5, BASALT[0]);
  light.on.rect(px - 1, py, 4, 2, eyes).rect(px - 2, py - 1, 2, 2, eyes);
}

/** Bare trees of ice, with the light that they keep. */
export function antler(pen: Pen, light: Pen, how: Stag, at: P, side: 1 | -1, lit: number, bark?: Ramp): void {
  const near = side < 0;
  const go = ((): ((dx: number, dy: number) => P) => {
    const [x, y] = turned(at, tilt(how))(near ? -5 : 1, -7);
    const a = (tilt(how) - 0.42) * 0.8;
    const from = turned([x, y], a);
    return (dx, dy) => from(side * dx, dy);
  })();
  const ramp = bark ?? (near ? ICE.slice(1) : ICE.slice(0, 4));
  const beam = [go(0, 0), go(22, -4), go(32, -26), go(22, -50)];
  const stick = (from: P, bend: P, tip: P, wide: number): void => {
    pen.tube([from, bend, tip], [wide, wide * 0.8, 0.4], ramp, { edge: INK });
    const shine = along([from, bend, tip], 1 - lit * 0.85);
    light.tube(
      [shine, along([from, bend, tip], 1 - lit * 0.35), tip],
      [wide * (0.2 + lit * 0.3), wide * 0.34, 0.3],
      [near ? ICE[4] : ICE[3]],
    );
  };
  for (const [t, dx, dy] of [
    [0.24, 9, -20],
    [0.44, 25, -7],
    [0.6, -9, -17],
    [0.7, 21, -13],
    [0.84, 9, -13],
  ] as const) {
    const root = along(beam, t),
      a = (tilt(how) - 0.42) * 0.8;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const off = (x: number, y: number): P => [root[0] + side * x * c - y * s, root[1] + side * x * s + y * c];
    stick(root, off(dx * 0.75, dy * 0.3), off(dx, dy), 2.7);
  }
  pen.tube(beam, [2.4, 3.9, 3, 0.6], ramp, { edge: INK });
  light.tube(
    [along(beam, 1 - lit * 0.5), along(beam, 1 - lit * 0.2), beam[3]],
    [0.7 + lit * 0.6, 0.9, 0.3],
    [near ? ICE[4] : ICE[3]],
  );
  // What drips from them never gets to fall.
  if (near && !bark)
    for (const [t, long] of [
      [0.35, 7],
      [0.48, 10],
      [0.6, 6],
    ] as const) {
      const [x, y] = along(beam, t);
      pen.tube(
        [
          [x, y + 2],
          [x, y + 2 + long],
        ],
        [1.2, 0.3],
        ICE.slice(3),
      );
    }
}
