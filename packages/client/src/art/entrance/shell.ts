import { INK, RAMPS, type Color, type Ramp } from '../palette.ts';
import { noise } from '../pixels.ts';
import type { Sketch } from '../sketch.ts';
import { Pen, clamp, dice } from '../village/pen.ts';
import { SIDE, backAt, edgeAt } from './profile.ts';

// The shell of the beast from its side, from the ground up: only the scene that opens the game sees it from there. It is
// as long as from above, and everything is counted from the middle of its edge.

export const SHEET = { width: 780, height: 250 };
export const FEET = { x: 390, y: 150 };

const { shell: SHELL, grass: GRASS, hide: HIDE, root: ROOT, soil: SOIL, spring: SPRING, blossom: PINK } = RAMPS;
const pick = (ramp: Ramp, light: number): Color => ramp[clamp(Math.floor(light * ramp.length), 0, ramp.length - 1)];

/** The big plates of its back: two rows from the edge up, each one with the steps of its years. */
function plates(x: number, y: number): Color {
  const { rx, sag } = SIDE,
    top = backAt(x) + sag,
    up = clamp(y / top);
  // Towards its ends they are seen from their side.
  const around = Math.asin(clamp(x / (rx + 6), -1, 1)) / (Math.PI / 2);
  // The line between the two rows goes up and down, so that each plate has six sides.
  const zigzag = Math.abs(((around * 7 + 20) % 1) * 2 - 1);
  const middle = 0.5 + (0.5 - zigzag) * 0.16;
  const row = up < middle ? 0 : 1,
    turn = around * 7 + 20 + row * 0.5,
    along = turn - Math.floor(turn),
    tall = row === 0 ? up / middle : (up - middle) / (1 - middle);
  const wide = (rx / 7) * 1.25 * Math.cos(around * 1.2);
  const [u, v] = [(along * 2 - 1) * 1.02, 1 - tall * 2];
  const rough = (noise(x + 40, y + 70, 9) - 0.5) * 3;
  const toSide = (1 - Math.abs(u)) * wide * 0.5 + rough * 0.4,
    toLid = (1 - Math.abs(v)) * top * (row === 0 ? middle : 1 - middle) * 0.5 + rough * 0.4,
    near = Math.min(toSide, toLid);
  if (near < 1.4) return INK;
  if (near < 2.8) return SHELL[0];
  // The side of each step that looks at the light, and the one that does not.
  const depth = near + rough,
    isStep = [7, 14, 22].some((at) => Math.abs(depth - at) < 1),
    side = toSide < toLid ? (u < 0 ? 1 : -1) : v < 0 ? 0.9 : -0.9;
  const bevel = depth < 24 ? side * 0.13 : 0;
  const light =
    0.52 +
    bevel +
    up * 0.15 -
    around * 0.15 -
    (isStep ? 0.2 : 0) +
    (noise(x, y, 5) - 0.5) * 0.18 +
    (noise(x + 90, y * 3, 18) - 0.5) * 0.14 +
    (dice(Math.floor(turn), row, 4) - 0.5) * 0.12;
  return pick(SHELL, clamp(light, 0.17, 0.99));
}

/** Grass and what blossoms in it. `fine`: how light it is there. */
function turf(x: number, y: number, light: number): Color {
  const [u, v] = [x + noise(x + 500, y + 500, 15) * 22, y + noise(x + 800, y + 500, 15) * 16];
  const fine = light + (noise(u + 500, v * 1.7 + 300, 26) - 0.5) * 0.4 + (noise(x + 500, y + 500, 4) - 0.5) * 0.24;
  const bloom = noise(x + 910, y + 340, 24);
  if (bloom > 0.7 && dice(x >> 1, y >> 1, 21) < (bloom - 0.7) * 1.6)
    return dice(x >> 1, y >> 1, 8) > 0.4 ? PINK[3] : PINK[4];
  return pick(GRASS, clamp(fine, 0, 0.99));
}

/** How far down from the top its grass hangs over the plates once everything has fallen: in tongues. */
const hangs = (x: number): number =>
  30 + noise(x + 700, 9, 46) * 44 + noise(x + 700, 31, 13) * 22 + dice(Math.floor((x + 800) / 3), 5) * 9;

/** The plates that hang from its edge. */
function rim(x: number, down: number): Color {
  const around = Math.asin(clamp(x / (SIDE.rx + 6), -1, 1)) / (Math.PI / 2),
    turn = around * 12 + 40,
    along = turn - Math.floor(turn);
  if (Math.min(along, 1 - along) * (SIDE.rx / 12) < 1.3 || down < 1.4) return INK;
  const moss = noise(x + 400, down + 90, 17) * 0.7 + noise(x + 480, down + 20, 5) * 0.3 + (1 - down / SIDE.rim) * 0.24;
  if (moss > 0.75) return pick(GRASS, clamp(0.5 - down / 60 + (noise(x, down, 4) - 0.5) * 0.4, 0, 0.8));
  if (moss > 0.71) return SHELL[0];
  const groove = Math.abs(down - 10) < 1 || Math.abs(down - 18) < 1 ? 0.13 : 0;
  return pick(
    SHELL,
    clamp(
      0.86 -
        (down / SIDE.rim) * 0.52 -
        (along - 0.5) * 0.26 -
        groove -
        around * 0.08 +
        (noise(x, down, 4) - 0.5) * 0.18,
      0.17,
      0.99,
    ),
  );
}

/** Each plate of its edge ends round, a bit lower than the next one. */
const hem = (x: number): number => {
  const around = Math.asin(clamp(x / (SIDE.rx + 6), -1, 1)) / (Math.PI / 2),
    turn = around * 12 + 40,
    along = turn - Math.floor(turn);
  return (SIDE.rim - 5 * Math.abs(along * 2 - 1) ** 2.4) * Math.sqrt(1 - Math.min(1, Math.abs(x / SIDE.rx)) ** 14);
};

/** The skin of its belly, with folds, in the shade. It goes behind the legs of this side. */
export function belly(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y);
  const { rx, belly: deep } = SIDE;
  pen.paint([-rx, 0, rx, deep + 30], (x, y) => {
    const at = x / (rx - 26),
      low = edgeAt(x) + deep * Math.max(0, 1 - at ** 4) ** 0.6;
    if (Math.abs(at) > 1 || y > low) return null;
    if (y > low - 1.6) return INK;
    const fold = Math.sin(x / 11 + Math.sin(y / 9) * 1.4 + noise(x + 500, y, 30) * 5);
    const down = (y - edgeAt(x)) / deep;
    return pick(
      HIDE,
      clamp(0.13 + down * 0.24 + (fold > 0.86 ? -0.14 : 0) + (noise(x + 400, y + 90, 8) - 0.5) * 0.2, 0, 0.5),
    );
  });
  return pen.contour().on;
}

/** Its back, with the grass of the farm, and the plates of its edge. */
export function shell(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y);
  const { rx } = SIDE;
  pen.paint([-rx - 6, -SIDE.high - 12, rx + 6, SIDE.sag + SIDE.rim + 4], (x, y) => {
    if (Math.abs(x) > rx) return null;
    const edge = edgeAt(x),
      up = edge - y,
      top = backAt(x) + edge;
    if (up < 0) return -up < hem(x) ? (-up > hem(x) - 1.5 ? INK : rim(x, -up)) : null;
    if (up > top) return null;
    const from = top - up,
      grass = hangs(x) * Math.max(0.35, 1 - (x / rx) ** 2);
    if (from < 1.3) return GRASS[from < 0.6 ? 0 : 3];
    if (from < grass) return turf(x, y, 0.72 - (from / 70) * 0.5 - (x / rx) * 0.16);
    if (from < grass + 2.4) return INK;
    // Moss, in the seams and where the rain stays.
    const moss = noise(x + 100, y + 400, 21) * 0.62 + noise(x + 160, y + 440, 6) * 0.38 - (from - grass) / 420;
    if (moss > 0.62)
      return pick(GRASS, clamp(0.34 + (moss - 0.62) * 2 + (noise(x, y, 4) - 0.5) * 0.3 - (x / rx) * 0.1, 0, 0.7));
    return plates(x, up);
  });
  return pen.contour().on;
}

/** Roots and earth that hang from its edge once it is up: they were what held it to the ground. */
export function hanging(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y);
  for (let i = 0; i < 46; i++) {
    const x = -300 + (i + dice(i, 1) * 0.9) * 13,
      from = edgeAt(x) + SIDE.rim - 6,
      long = 12 + dice(i, 2) ** 2 * 50;
    pen.tube(
      [
        [x, from],
        [x + (dice(i, 3) - 0.5) * 12, from + long * 0.55],
        [x + (dice(i, 4) - 0.5) * 18, from + long],
      ],
      [1.2 + dice(i, 5) * 2.6, 0.5],
      ROOT,
      { edge: INK },
    );
    if (dice(i, 6) > 0.62)
      pen.ball(x + 1, from + 3, 5 + dice(i, 7) * 5, 3.5 + dice(i, 8) * 3, SOIL.slice(0, 4), { edge: INK });
  }
  return pen.contour().on;
}

/** The slope of grass that hides it all while it is a hill: cut in strips, they slide down one after another. */
export function slope(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y);
  const wide = SIDE.rx + 52;
  pen.paint([-wide, -SIDE.high - 16, wide, 98], (x, y) => {
    // In the middle the grass of its back is seen over it. Towards the ends there is nothing but slope, down to the land.
    const at = Math.abs(x / wide),
      bare = 26 * Math.max(0, 1 - Math.abs(x / (SIDE.rx - 24)) ** 6),
      back = Math.abs(x) < SIDE.rx - 4 ? backAt(x) + 5 - bare : 0,
      foot = 104 * (1 - at ** 6) - 42,
      // Its two ends are round: on the ash and on the snow there is no grass around them.
      ends = 22 * clamp((at - 0.84) / 0.16) ** 2;
    const top = ends - Math.max(back, foot) + (noise(x + 640, 5, 30) - 0.5) * 9,
      from = y - top;
    // It ends in tufts, over the grass of the land.
    const low =
      84 - ends - 46 * at ** 4 + (noise(x + 210, 3, 28) - 0.5) * 22 + (dice(Math.floor((x + 800) / 2), 15) - 0.5) * 9;
    if (from < 0 || y > low) return null;
    if (from < 1.2) return GRASS[4];
    // In the shade towards its foot, where it takes the light of the land again.
    const land = clamp((y + 4) / 44);
    return turf(x + 77, y + 30, (0.72 - clamp(from / 130) * 0.34 - (x / wide) * 0.1) * (1 - land) + 0.54 * land);
  });
  // Bushes and stones at its foot, in clumps: in a row they look planted.
  for (const [x, y, r] of [
    [-287, 41, 10],
    [-270, 47, 6],
    [-158, 38, 7],
    [52, 58, 9],
    [67, 53, 12],
    [90, 60, 7],
  ])
    for (const [dx, dy, k] of [
      [-0.7, 0.1, 0.7],
      [0.7, 0.15, 0.75],
      [0, -0.3, 1],
    ])
      pen.ball(x + dx * r, y + dy * r, r * k, r * k * 0.8, SPRING.slice(0, 4), { edge: SPRING[0] });
  pen
    .ball(-144, 43, 9, 6, SHELL.slice(1, 5), { edge: SHELL[0] })
    .ball(-131, 45, 5, 3.4, SHELL.slice(1, 5), { edge: SHELL[0] });
  return pen.on;
}

/** What has grown over its head, all but its eyelid, which looks like a stone. */
export function mound(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y);
  pen.paint([-84, -96, 134, 92], (x, y) => {
    const at = (x - 22) / 104,
      top = 50 - 122 * Math.max(0, 1 - Math.abs(at) ** 2.6) ** 0.7 + (noise(x + 340, 12, 24) - 0.5) * 12;
    const low =
      72 -
      40 * Math.min(1, Math.abs(at)) ** 4 +
      (noise(x + 290, 3, 28) - 0.5) * 16 +
      (dice(Math.floor((x + 800) / 2), 16) - 0.5) * 9;
    if (y < top || y > low || Math.hypot((x - 55) / 24, (y - 3) / 18) < 1 + (noise(x + 100, y + 100, 6) - 0.5) * 0.3)
      return null;
    if (y < top + 1.2) return GRASS[4];
    const land = clamp((y - 22) / 34);
    return turf(x + 210, y + 130, (0.68 - ((y - top) / 110) * 0.36 - at * 0.1) * (1 - land) + 0.54 * land);
  });
  for (const [x, y, r] of [
    [-42, 20, 10],
    [94, 30, 9],
    [8, 34, 7],
  ])
    for (const [dx, dy, k] of [
      [-0.7, 0.1, 0.7],
      [0.7, 0.15, 0.75],
      [0, -0.3, 1],
    ])
      pen.ball(x + dx * r, y + dy * r, r * k, r * k * 0.8, SPRING.slice(0, 4), { edge: SPRING[0] });
  return pen.on;
}

/** The earth that was under it, once it is not there any more. */
export function scar(): Sketch {
  const pen = new Pen(SHEET.width, SHEET.height, FEET.x, FEET.y),
    wide = SIDE.rx + 26;
  return pen.paint([-wide, -30, wide, 22], (x, y) => {
    const half =
      19 * Math.sqrt(Math.max(0, 1 - (x / wide) ** 6)) +
      (noise(x + 70, 4, 14) - 0.5) * 9 +
      (dice((x + 800) >> 1, 17) - 0.5) * 4;
    if (Math.abs(y + 3) > half) return null;
    const light = 0.3 + ((y + 24) / 60) * 0.5 + (noise(x + 500, (y + 60) * 2, 9) - 0.5) * 0.6;
    return pick(SOIL, clamp(light, 0, 0.8));
  }).on;
}
