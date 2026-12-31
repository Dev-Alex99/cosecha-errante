import { HILL, WAY } from '@ce/shared';
import beast from '../drawings/beast.ts';
import { INK, RAMPS, SHADOW, type Color, type Ramp } from '../palette.ts';
import { leg } from '../land.ts';
import { noise } from '../pixels.ts';
import { Sketch } from '../sketch.ts';
import { cell, clamp, dice, type P } from './pen.ts';

// What the village stands on: a beast that lay down so long ago that it took root. Everything from the middle of its back.

/** From the middle to where the grass ends, the plates around it, and what is seen of its side. */
export const BACK = { rx: 222, ry: 180, rim: 17, lip: 24 } as const;
const SIZE = { width: 600, height: 480 };
const FEET = { x: 252, y: 246 };
/** Where the way that comes from the other beast goes in, on its left: how far down, and half of what is open there. */
export const GATE = { y: WAY.to.y - HILL.y, half: 36 } as const;

const { grass: GRASS, spring: SPRING, soil: SOIL, ash: ROCK, linen: LINEN, blossom: PINK, straw: STRAW } = RAMPS;
/** Grass that nobody cuts. */
const DULL: Ramp = [...RAMPS.meadow, RAMPS.stem[2]];
const pick = (ramp: Ramp, light: number): Color => ramp[clamp(Math.floor(light * ramp.length), 0, ramp.length - 1)];

/** The fountain, and where each path goes. */
const PLAZA = { x: 12, y: 28 } as const;
const WAYS: readonly (readonly [P, P])[] = [
  [
    [-250, GATE.y],
    [PLAZA.x, PLAZA.y],
  ],
  [
    [-128, -8],
    [-100, 32],
  ],
  [
    [10, -70],
    [PLAZA.x, PLAZA.y],
  ],
  [
    [150, -12],
    [PLAZA.x, PLAZA.y],
  ],
  [
    [-74, 120],
    [-30, 34],
  ],
  [
    [150, 16],
    [246, 6],
  ],
  [
    [PLAZA.x, PLAZA.y],
    [82, 128],
  ],
];
const toSegment = (x: number, y: number, [[x0, y0], [x1, y1]]: readonly [P, P]): number => {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy));
  return Math.hypot(x - x0 - dx * t, (y - y0 - dy * t) * 1.25);
};
const wavy = (x: number, y: number): number =>
  (noise(x + 710, y + 354, 9) - 0.5) * 8 + (noise(x + 660, y + 304, 3) - 0.5) * 3;
const toWay = (x: number, y: number): number =>
  Math.min(...WAYS.map((way) => toSegment(x, y, way)), Math.hypot(x - PLAZA.x, (y - PLAZA.y) * 1.5) - 40) + wavy(x, y);

/** The edge of its back, where it goes down into the land, with what hangs over it. */
function side(x: number, y: number, along: number): Color | null {
  const { rx, ry, rim, lip } = BACK;
  if (y < 0 || Math.hypot(x / (rx + rim), (y - lip) / (ry + rim)) > 1) return null;
  const down = y - (ry + rim) * Math.sqrt(Math.max(0, 1 - (x / (rx + rim)) ** 2));
  const buried = lip - 3 - noise(x + 660, 7, 9) * 9;
  if (down > buried + 5) return null;
  if (down > buried) return down < buried + 2 ? SPRING[3] : SPRING[noise(x + 640, y + 284, 3) > 0.5 ? 1 : 2];
  const strand = Math.floor((x + 640) / 4),
    vine = dice(strand, 51),
    across = (x + 640) % 4;
  if (vine >= 0.45 && down < 4 + vine * 14) return SPRING[across === 0 ? 0 : across === 1 ? 3 : 2];
  if (Math.min(along, 1 - along) < 0.05 || down < 1.2) return INK;
  return pick(ROCK, clamp(0.6 - (down / lip) * 0.6 + (noise(x + 640, y + 284, 4) - 0.5) * 0.24, 0, 0.7));
}

/** The plates around it: stone by now, and moss. */
function plates(x: number, y: number, out: number, within: number, turn: number): Color {
  const along = turn - Math.floor(turn),
    across = clamp((within - 1) / (within / out - 1));
  if (out > 0.995) return INK;
  const cover =
    noise(x + 1040, y + 684, 24) * 0.66 +
    noise(x + 649, y + 364, 6) * 0.34 +
    (1 - across) * 0.22 +
    (dice(Math.floor(turn), 3) - 0.5) * 0.2;
  if (cover > 0.62) return cover < 0.65 ? SPRING[4] : SPRING[noise(x + 640, y + 284, 4) > 0.55 ? 3 : 2];
  if (along < 0.045 || within < 1.012) return INK;
  const angle = Math.atan2(y / BACK.ry, x / BACK.rx);
  const bump = Math.sin(along * Math.PI) ** 0.6 * Math.sin(clamp(across, 0.02, 0.98) * Math.PI) ** 0.5;
  const facing = Math.sin(angle) * (across - 0.5) + Math.cos(angle) * (along - 0.5);
  return pick(ROCK, clamp(0.4 + bump * 0.34 - facing * 0.5 + (noise(x + 640, y + 284, 6) - 0.5) * 0.24, 0.1, 0.99));
}

const OLD_SLABS: Ramp = ROCK.slice(0, 4);
const NEW_SLABS: Ramp = [ROCK[2], ROCK[3], ROCK[4], LINEN[3]];

/** A slab of the paths, the earth where there is none, or the grass that has grown over it. */
function path(x: number, y: number, way: number, weeds: number, lively: boolean): Color | null {
  const [u, v] = [x + 640, y + 284],
    inPlaza = Math.hypot(x - PLAZA.x, (y - PLAZA.y) * 1.5) < 41,
    kept = lively ? 0.95 : 0.46;
  if ((inPlaza || way < 7) && weeds < kept) {
    const { id, gap } = cell(u, v * 1.45, inPlaza ? 9 : 7, 9);
    if (!lively && id < 0.2) return SOIL[2];
    if (gap < 1.2) return lively ? SOIL[1] : DULL[0];
    return pick(lively ? NEW_SLABS : OLD_SLABS, clamp(0.45 + (id - 0.5) * 0.8 + (noise(u, v, 5) - 0.5) * 0.2, 0, 0.99));
  }
  if (way < 11 && weeds < kept + 0.12) return SOIL[way < 9.5 ? (noise(u, v, 4) > 0.65 ? 4 : 3) : 2];
  return null;
}

/** Flowers where somebody goes by, and tall weeds where nobody does. */
function grown(u: number, v: number, weeds: number, lively: boolean): Color | null {
  if (!lively) {
    const blade = dice(u >> 2, v >> 2, 41);
    return weeds > 0.5 && blade < 0.4 && u % 4 === Math.floor(blade * 10) ? DULL[v % 4 < 2 ? 4 : 3] : null;
  }
  const bloom = noise(u + 500, v + 20, 26),
    column = Math.floor(u / 4),
    shift = (column % 2) * 2;
  if (bloom <= 0.6 || dice(column, Math.floor((v + shift) / 4), 43) >= (bloom - 0.6) * 2.4) return null;
  const [a, b] = [u % 4, (v + shift) % 4];
  if (a < 3 && b < 2) return (bloom > 0.72 ? PINK : STRAW)[a === 1 && b === 0 ? 4 : 3];
  return a === 1 ? GRASS[0] : null;
}

/** Its back at that point. `alive`: whether somebody looks after that part of it. */
export function ground(x: number, y: number, within: number, alive: boolean): Color {
  const [u, v] = [x + 640, y + 284];
  const weeds = noise(u + 210, v + 210, 12) * 0.6 + noise(u + 210, v + 90, 4) * 0.4;
  const trodden = path(x, y, toWay(x, y), weeds, alive) ?? grown(u, v, weeds, alive);
  if (trodden) return trodden;
  const [bu, bv] = [u + noise(u, v, 15) * 24, v + noise(u + 300, v + 300, 15) * 24];
  const light =
    noise(bu, bv, 48) * 0.45 +
    noise(bu + 200, bv, 16) * 0.32 +
    noise(u, v + 200, 5) * 0.12 +
    0.12 -
    x / 3200 -
    y / 2600 -
    (within > 0.955 ? 0.18 : 0);
  return pick(alive ? GRASS : DULL, clamp(light, 0, 0.79));
}

/** Through the gate there are no plates: the path goes on over the edge, down to the land. `null` is anywhere else. */
function gate(x: number, y: number, out: number): Color | null {
  const aside = Math.abs(y - GATE.y) - GATE.half + (noise(x + 640, y + 284, 5) - 0.5) * 5;
  if (x > 0 || aside > 0 || out > 1.05) return null;
  if (aside > -1.4) return INK;
  const [u, v] = [x + 640, y + 284];
  return toWay(x, y) < 11 ? ground(x, y, 0.9, false) : DULL[noise(u, v, 6) > 0.5 ? 2 : 1];
}

/** Its back, and what it throws on the land around. */
function shell(): Sketch {
  const { rx, ry, rim, lip } = BACK;
  const sketch = new Sketch(SIZE.width, SIZE.height);
  sketch.pixels.forEach((_, i) => {
    const x = (i % sketch.width) - FEET.x,
      y = Math.floor(i / sketch.width) - FEET.y;
    const out = Math.hypot(x / (rx + rim), y / (ry + rim)),
      within = Math.hypot(x / rx, y / ry);
    const turn = (Math.atan2(y / ry, x / rx) / (Math.PI * 2) + 0.5) * 26;
    const shaded = Math.hypot((x - 9) / (rx + rim), (y - lip - 9) / (ry + rim)) < 1 ? SHADOW : null;
    sketch.pixels[i] =
      (within > 1 ? gate(x, y, out) : null) ??
      (out > 1
        ? (side(x, y, turn - Math.floor(turn)) ?? shaded)
        : within > 1
          ? plates(x, y, out, within, turn)
          : ground(x, y, within, false));
  });
  return sketch;
}

/** What is left of its head: stone, with the eye shut, and moss. It is that of the beast when it dies. */
function elder(): Sketch {
  const { body } = beast.clips.die;
  const last = (body as readonly Sketch[]).at(-1)!;
  const head = new Sketch(last.width, last.height);
  const hide: Ramp = RAMPS.hide,
    horn: Ramp = RAMPS.shell;
  last.pixels.forEach((color, i) => {
    if (!color) return;
    const [x, y] = [i % last.width, Math.floor(i / last.width)];
    const at = hide.indexOf(color),
      bone = horn.indexOf(color);
    head.pixels[i] = bone >= 0 ? ROCK[clamp(bone - 2, 0, 3)] : at < 0 ? color : stone(at, x, y);
  });
  return head;
}
function stone(at: number, x: number, y: number): Color {
  if (cell(x, y * 1.2, 17, 3).gap < 0.9) return RAMPS.basalt[1];
  const moss = noise(x + 40, y + 40, 13) * 0.65 + noise(x, y, 4) * 0.35;
  if (moss > 0.6 && y < 110) return SPRING[clamp(at - 1, 1, 3)];
  return ROCK[clamp(at - 1 + (noise(x, y, 5) > 0.6 ? 1 : 0), 0, 4)];
}

/** One of its feet, which are boulders now. */
function boulder(): Sketch {
  const { width, height, data } = leg();
  const foot = new Sketch(width, height);
  foot.pixels.forEach((_, i) => {
    const [r, g, b, a] = data.subarray(i * 4, i * 4 + 4);
    if (a === 0) return;
    const [x, y] = [i % width, Math.floor(i / width)],
      light = (r * 0.3 + g * 0.59 + b * 0.11) / 190;
    const moss = noise(x + 60, y + 60, 14) * 0.7 + noise(x, y, 4) * 0.3 - y / 260;
    const isEdge = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}` === INK;
    foot.pixels[i] = isEdge
      ? INK
      : moss > 0.42
        ? pick(SPRING, clamp(light * 0.9, 0.1, 0.79))
        : pick(ROCK, clamp(light, 0, 0.9));
  });
  return foot;
}

/** The same land once somebody looks after it, around the houses first, to go over the other. Its edge is ragged. */
export function greens(): Sketch {
  const sketch = new Sketch(SIZE.width, SIZE.height);
  sketch.pixels.forEach((_, i) => {
    const x = (i % sketch.width) - FEET.x,
      y = Math.floor(i / sketch.width) - FEET.y,
      within = Math.hypot(x / BACK.rx, y / BACK.ry);
    if (within < 0.93 + (noise(x + 640, y + 284, 14) - 0.5) * 0.16) sketch.pixels[i] = ground(x, y, within, true);
  });
  return sketch;
}

/** All of it: the feet stick out under its shell, and the head, on the side where it was going. */
export function hill(): { body: Sketch; size: typeof SIZE; feet: typeof FEET } {
  const body = new Sketch(SIZE.width, SIZE.height),
    foot = boulder();
  for (const [x, y] of [
    [-186, -242],
    [56, -242],
    [-186, 126],
    [56, 126],
  ])
    body.add(foot, FEET.x + x, FEET.y + y);
  body.add(elder(), FEET.x + 182, FEET.y - 90);
  return { body: body.add(shell()), size: SIZE, feet: FEET };
}
