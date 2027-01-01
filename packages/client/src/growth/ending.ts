import { BIOMES, Biome, type BiomeId, type DayTale } from '@ce/shared';
import { INK, RAMPS } from '../art/palette.ts';
import { Growth, dice, lineThrough, toPixel, type Point, type Span, type Tones } from './brush.ts';
import { BARK, BLUE, DRY, GOLD, PINK, RED, VINE } from './pieces.ts';

// The tree of the journey, which grows out of the heart when it ends: a bough for each land and a shoot for each day.

/** In its pixels. A window has at least as many: see `pixelOf`, in end.ts. */
export const TREE = { width: 640, height: 360, middle: 320, foot: 300, top: 101 } as const;
/** Where the ground of each land is, by its middle: the bough gets there from the trunk. */
export const LANDS: readonly { x: number; y: number }[] = [
  { x: 176, y: 236 },
  { x: 470, y: 180 },
  { x: 184, y: 128 },
];
/** That of the village, on the root of that side, and the flowers of what can be chosen, which hang from the roots. */
export const VILLAGE = { x: 392, y: 268 } as const;
export const BUDS: readonly { x: number; y: number }[] = [
  { x: 238, y: 343 },
  { x: 366, y: 343 },
];
/** Where what the group has just won blooms, in the gaps that the boughs leave: all that there is to win may come at once. */
const HONOURS: readonly { x: number; y: number; said: 'right' | 'left' }[] = [
  { x: 412, y: 122, said: 'right' },
  { x: 286, y: 200, said: 'left' },
  { x: 355, y: 249, said: 'right' },
  { x: 268, y: 100, said: 'left' },
  { x: 342, y: 284, said: 'right' },
  { x: 376, y: 93, said: 'right' },
  { x: 262, y: 282, said: 'left' },
  { x: 350, y: 163, said: 'right' },
];
/** From where on the trunk each bough comes out. */
const FORKS = [262, 212, 158] as const;

/** What the beast has not got to see: as the sky of the night. */
const UNSEEN: Tones = [RAMPS.tick[0], RAMPS.hide[0], RAMPS.locust[0], RAMPS.hide[1]];
const PETALS: Readonly<Record<BiomeId, Tones>> = { [Biome.Forest]: PINK, [Biome.Volcano]: RED, [Biome.Ice]: BLUE };

/** The most flowers of a shoot, and the most dry leaves. */
const MOST = 6,
  WITHERED = 3;
/** Life of the beast that a day can cost and still come into flower. */
const HARD = 60;

/** Of all that it takes to grow, from 0 to 1, when the trunk is whole, and between when and when the days open. */
const TRUNK = 0.4,
  DAYS = { from: 0.2, to: 0.8 } as const,
  /** A bough comes out this long before its first day, and gets to its land in `lasts`. */
  BOUGH = { before: 0.13, lasts: 0.16 },
  OPENS = 0.05,
  LAST = 0.86;

export interface Tree {
  lands: readonly BiomeId[];
  days: readonly DayTale[];
  won: boolean;
  /** The last Queen got to come out. */
  met: boolean;
}
/** When each thing happens, of all that the tree takes to grow. */
export interface Moments {
  /** Each day opens, and whether it has flowers. */
  days: readonly { at: number; blooms: boolean }[];
  /** The bough gets to each land. */
  lands: readonly number[];
  /** The flower at the top, or the shoot of whoever has not got there. */
  last: number;
}

/** `Living` goes fast at first and slowly at the end: with this, things come out when they say. */
const eased = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 2;
const during = (from: number, lasts: number): Span => [eased(from), eased(from + lasts)];

const trunkAt = (y: number): number => TREE.middle + Math.sin((y - TREE.top) * 0.03) * 5;
const cost = ({ harm }: DayTale): number => harm.reduce((sum, { life }) => sum + life, 0);
/** Where the beast fell nothing grows any more. */
const isBare = ({ days, won }: Tree, day: DayTale): boolean => cost(day) > HARD || (!won && day === days.at(-1));

export function momentsOf(tree: Tree): Moments {
  const { lands, days, won } = tree;
  const step = (DAYS.to - DAYS.from) / Math.max(1, days.length - 1);
  const openings = days.map((day, i) => ({ at: DAYS.from + i * step, blooms: !isBare(tree, day) }));
  return {
    days: openings,
    lands: lands.map((_, i) => {
      const first = days.findIndex(({ stretch }) => stretch === i);
      // Those that nobody got to see come out of the dark together.
      return first < 0 ? DAYS.to - BOUGH.lasts : Math.max(0.06, openings[first].at - BOUGH.before);
    }),
    last: won ? LAST : LAST + 0.02,
  };
}

/** The last land that the beast got to see, or how many there are if it saw them all. */
const lastOf = ({ won, met, lands, days }: Tree): number => (won || met ? lands.length : (days.at(-1)?.stretch ?? 0));

/** Of all the journey. Whoever draws it as `still` sees all of it at once. */
export function treeOf(told: Tree): Growth {
  const { lands, days } = told,
    tree = new Growth(TREE.width, TREE.height),
    moments = momentsOf(told);
  const last = lastOf(told);
  const best = Math.max(1, ...days.map(({ harvested, saved }) => harvested + saved));

  roots(tree);
  lands.forEach((biome, i) => {
    const isSeen = i <= last,
      { x, y } = LANDS[i],
      from = FORKS[i],
      side = Math.sign(x - TREE.middle),
      start = moments.lands[i];
    const line = lineThrough([
      [trunkAt(from + 14), from + 14],
      [TREE.middle + side * 34, from - 2],
      [TREE.middle + side * 80, y + 26],
      [x + side * -22, y + 22],
      [x, y + 12],
    ]);
    tree.root({ line, wide: [isSeen ? 5 : 3, 1.6], tones: isSeen ? BARK : UNSEEN, span: during(start, BOUGH.lasts) });
    const mine = days.filter(({ stretch }) => stretch === i);
    mine.forEach((day, k) => {
      const along = 0.2 + (0.5 * (k + 0.5)) / mine.length;
      shoot(tree, line[Math.floor(along * line.length)], side, day, {
        flowers: Math.ceil(((day.harvested + day.saved) / best) * MOST),
        petals: PETALS[biome],
        bare: isBare(told, day),
        at: moments.days[days.indexOf(day)].at,
      });
    });
  });
  trunk(tree, last < lands.length ? FORKS[last] - 8 : TREE.top);
  return tree;
}

/** They do not get to what is said of each one: in a low window it goes as far as there. */
function roots(tree: Growth): void {
  // That of the village goes first: the thin one that it comes out of would be cut in two by its edge.
  const up = lineThrough([
    [VILLAGE.x + 14, TREE.foot + 15],
    [VILLAGE.x + 5, TREE.foot - 4],
    [VILLAGE.x, VILLAGE.y + 8],
  ]);
  tree.root({ line: up, wide: [2.8, 2], tones: BARK, span: during(0.1, 0.12) });
  for (const side of [-1, 1])
    for (const [reach, drop, wide] of [
      [side < 0 ? 104 : 110, 20, 4.2],
      [90, 16, 3.4],
      [44, 20, 2.6],
    ] as const)
      tree.root({
        line: lineThrough([
          [TREE.middle, TREE.foot - 12],
          [TREE.middle + side * reach * 0.25, TREE.foot + drop * 0.35],
          [TREE.middle + side * reach * 0.6, TREE.foot + drop * 0.55],
          [TREE.middle + side * reach, TREE.foot + drop],
        ]),
        wide: [wide, 0.8],
        tones: BARK,
        span: during(0, 0.16),
      });
  for (const { x, y } of BUDS) {
    const line = lineThrough([
      [x + 8, TREE.foot + 11],
      [x + 1, TREE.foot + 22],
      [x - 1, y - 8],
      [x, y],
    ]);
    const [a, b] = line[Math.floor(line.length * 0.45)];
    tree
      .root({ line, wide: [2.2, 1.3], tones: VINE, span: during(0.12, 0.12) })
      .leaf(a, b, 0.5, 7, VINE, during(0.2, 0.06));
  }
}

/** It goes over where its boughs come out. What is over `top` is still to grow. */
function trunk(tree: Growth, top: number): void {
  const when = (y: number): number => ((TREE.foot - y) / (TREE.foot - TREE.top)) * TRUNK;
  const line = (to: number, until: number): Point[] =>
    Array.from({ length: to - until }, (_, i): Point => [trunkAt(to - i), to - i]);
  if (top > TREE.top) {
    const span = during(DAYS.to - BOUGH.lasts, BOUGH.lasts);
    tree.root({ line: line(top + 2, TREE.top), wide: [4, 1.2], tones: UNSEEN, span });
  }
  const wide = [9, top > TREE.top ? 4.6 : 3.2] as const;
  tree.root({ line: line(TREE.foot, top), wide, tones: BARK, span: [0, eased(when(top))] });
}

/**
 * What comes out the last of all, in a picture of its own: over the trunk, its pixels would come out with it. `x` and `y`:
 * where that picture goes.
 */
export function crownOf(told: Tree): { growth: Growth; x: number; y: number } {
  const { won, met, lands } = told,
    last = lastOf(told),
    growth = new Growth(CROWN, CROWN),
    middle = (CROWN - 1) / 2;
  const top = won ? TREE.top - 3 : met ? TREE.top + 16 : last < lands.length ? FORKS[last] - 8 : TREE.top;
  if (won) growth.flower(middle, middle, 23, { petals: 11, tones: RED, heart: RAMPS.straw[4] });
  else
    growth
      .leaf(middle, middle, -2.4, 15, VINE, [0, 0.6])
      .leaf(middle, middle, -0.8, 17, VINE, [0.2, 0.7])
      .flower(middle, middle - 4, 4.6, { petals: 5, tones: GOLD, heart: RAMPS.straw[4], span: [0.6, 1] });
  return { growth, x: trunkAt(top) - middle, y: top - middle };
}
const CROWN = 51;

/** One of those flowers, on its stalk out of the trunk. `at`: its middle, and the side for its name. Null if no more fit. */
export function honourOf(
  i: number,
  tones: Tones,
): { growth: Growth; x: number; y: number; at: (typeof HONOURS)[number] } | null {
  const at = HONOURS.at(i);
  if (!at) return null;
  const { x, y } = at,
    start = trunkAt(y + 18),
    left = Math.floor(Math.min(x, start)) - 10,
    top = y - 10;
  const growth = new Growth(Math.ceil(Math.abs(x - start)) + 20, 36);
  const line = lineThrough([
    [start - left, 28],
    [(x * 2 + start) / 3 - left, 24],
    [x - left, 10],
  ]);
  growth
    .root({ line, wide: [2, 1.1], tones: VINE, span: [0, 0.6] })
    .leaf((x + start) / 2 - left, 26, x < start ? -2.2 : -0.9, 8, VINE, [0.3, 0.6])
    .flower(x - left, 10, 8, { petals: 7, tones, heart: RAMPS.straw[4], span: [0.6, 1] });
  return { growth, x: left, y: top, at };
}

interface Shoot {
  flowers: number;
  petals: Tones;
  bare: boolean;
  at: number;
}
/** What a day left on the bough: flowers for what was pulled out in time, and dry leaves for what woke up. */
function shoot(tree: Growth, [x, y]: Point, side: number, day: DayTale, { flowers, petals, bare, at }: Shoot): void {
  const long = 30,
    roll = (n: number): number => dice(day.day * 13 + n, day.stretch);
  const line = lineThrough([
    [x, y],
    [x + side * 5, y - long * 0.4],
    [x + side * (3 + roll(0) * 10), y - long],
  ]);
  tree.root({ line, wide: [1.9, 0.8], tones: bare ? DRY : BARK, span: during(at - OPENS, OPENS) });
  const along = (part: number): Point => line[Math.min(line.length - 1, Math.floor(part * line.length))];
  for (let i = 0; i < Math.min(WITHERED, day.awakened); i++) {
    const [a, b] = along(0.25 + i * 0.22);
    tree.leaf(a, b, side * (i % 2 ? -1 : 1) > 0 ? 0.9 : 2.2, 6, DRY, during(at, OPENS));
  }
  if (bare) return;
  for (let i = 0; i < 2; i++) {
    const [a, b] = along(0.35 + i * 0.3);
    tree.leaf(a, b, i % 2 ? -0.5 : -2.6, 7, VINE, during(at - OPENS / 2, OPENS));
  }
  for (let i = 0; i < flowers; i++) {
    const [a, b] = along(1 - i * 0.16),
      off = i === 0 ? 0 : (i % 2 ? 1 : -1) * (4 + roll(i) * 3);
    const span = during(at + i * 0.008, OPENS);
    tree.flower(a + off, b, i === 0 ? 4.6 : 3.6, { petals: 6, tones: petals, heart: RAMPS.straw[4], span });
  }
}

/** Whoever waits in a land has fallen in this journey. */
export const fellIn = (days: readonly DayTale[], biome: BiomeId): boolean =>
  days.some(({ fell }) => fell.some((boss) => boss === BIOMES[biome].boss));

/** That land for whoever did not get there: its shape against the night. */
export function unseen(land: Growth): Growth {
  const { pixels } = land;
  const ink = toPixel(INK) & 0xffffff;
  for (let i = 0; i < pixels.length; i++) {
    if (land.births[i] === 0) continue;
    const pixel = pixels[i] & 0xffffff,
      light = (pixel & 0xff) + ((pixel >> 8) & 0xff) + (pixel >> 16);
    pixels[i] = toPixel(pixel === ink || light < 130 ? RAMPS.tick[0] : light < 420 ? RAMPS.hide[0] : RAMPS.locust[1]);
  }
  return land;
}
