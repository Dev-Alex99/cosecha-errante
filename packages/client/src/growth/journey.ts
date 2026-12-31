import { Biome, type BiomeId } from '@ce/shared';
import { INK, RAMPS, type Color } from '../art/palette.ts';
import { Growth, dice, lineThrough, type Point, type Span, type Tones } from './brush.ts';
import { BARK, GOLD, PINK } from './pieces.ts';

// The way of the whole journey, as a root of the beast: a hill for each land, whoever waits at its pass and the village
// where the beast rests between two of them.

/** In its pixels. Every hill takes the same, and between each two of them there is a village. */
export const MAP = { width: 244, height: 70, first: 40, apart: 82 } as const;
const GROUND = 52;
const HILL = 33;
/** From where to where the beast goes in each land, from its middle, and where it comes in to the first one. */
export const WALKS = { from: -26, to: 6, enters: -4 } as const;

/** Where the middle of that land is. */
export const landAt = (stretch: number): number => MAP.first + MAP.apart * stretch;
/** Where the beast stops at the village after that land. */
export const villageAt = (stretch: number): number => landAt(stretch) + MAP.apart / 2;
/** How much of the village stands again. */
export type Rebuilt = 'ruins' | 'half' | 'whole';
/** What the root goes up and down along the way. */
const roadAt = (x: number): number => GROUND + 13 + Math.sin(x * 0.077 - 1.4) * 4;

/** Its floor from the light to the shade, and the earth under it. */
const FLOORS: Readonly<Record<BiomeId, { floor: Tones; earth: Tones }>> = {
  [Biome.Forest]: { floor: RAMPS.spring, earth: RAMPS.soil },
  [Biome.Volcano]: { floor: RAMPS.ash, earth: RAMPS.basalt },
  [Biome.Ice]: { floor: RAMPS.snow, earth: RAMPS.ice },
};
const VALLEY = { floor: RAMPS.meadow, earth: RAMPS.soil } as const;

/** A piece of hill on the root, with its earth hanging. */
function hill(on: Growth, x: number, wide: number, { floor, earth }: { floor: Tones; earth: Tones }, at: Span): void {
  const deep = wide * 0.42;
  const top = (dx: number): number => GROUND - Math.sqrt(1 - (dx / (wide + 1)) ** 2) * wide * 0.14;
  const bottom = (dx: number): number =>
    GROUND + 1 + deep * (1 - (dx / wide) ** 2) ** 0.8 * (0.7 + 0.5 * dice(Math.floor((dx + 99) / 3), Math.round(x)));
  for (let dx = -wide - 1; dx <= wide + 1; dx++) {
    const from = Math.round(top(dx)),
      to = Math.abs(dx) > wide ? GROUND : Math.round(bottom(dx)),
      when = at[0] + ((at[1] - at[0]) * Math.abs(dx)) / wide;
    for (let y = from - 1; y <= to + 1; y++) {
      const edge = y < from || y > to || Math.abs(dx) > wide;
      const light = (y - GROUND) / deep;
      const tone =
        y <= from + 1
          ? floor[3]
          : y < GROUND + 2 + dice(dx, y) * 2
            ? floor[dice(dx, y + 9) > 0.7 ? 3 : 2]
            : earth[light < 0.3 ? 2 : light < 0.7 && dice(dx, y) > 0.2 ? 1 : 0];
      on.dot(Math.round(x + dx), y, edge ? INK : tone, when);
    }
  }
}

/** A solid of straight sides, from its peak: `lean` is how much its left side has of the light. */
function peak(
  on: Growth,
  x: number,
  foot: number,
  high: number,
  half: number,
  tones: Tones,
  cap: Tones,
  at: Span,
): void {
  for (let y = 0; y <= high; y++) {
    const w = Math.round((half * y) / high + dice(y, x) * 1.2);
    for (let dx = -w - 1; dx <= w + 1; dx++) {
      const snow = y < high * 0.4 + Math.sin(dx * 1.7) * 1.6;
      const lit = dx < w * 0.1 + Math.sin(y * 0.9) * 1.2;
      const from = snow ? cap : tones;
      const tone = Math.abs(dx) > w ? INK : lit ? from[from.length - 1] : from[from.length - 3];
      on.dot(x + dx, foot - high + y, tone, at[1] - ((at[1] - at[0]) * (high - y)) / high / 2 - 0.02);
    }
  }
  on.dot(x, foot - high - 1, INK, at[1]);
}

function tree(on: Growth, x: number, foot: number, r: number, tones: Tones, at: Span): void {
  on.root({
    line: lineThrough([
      [x, foot],
      [x, foot - r * 1.6],
    ]),
    wide: [1.3, 1],
    tones: BARK,
    span: at,
  });
  const y = foot - r * 1.9;
  on.disc(x, y, r + 1, INK, at[0], at[1] - at[0]);
  on.disc(x, y, r, tones[1], at[0], at[1] - at[0]);
  on.disc(x - r * 0.15, y - r * 0.2, r * 0.78, tones[2], at[0], at[1] - at[0]);
  on.disc(x - r * 0.3, y - r * 0.4, r * 0.42, tones[3], at[0], at[1] - at[0]);
}
/** What there is on each hill, to the left of whoever waits at its pass. */
const SCENES: Readonly<Record<BiomeId, (on: Growth, x: number, at: Span) => void>> = {
  [Biome.Forest](on, x, at) {
    tree(on, x - 13, GROUND - 3, 6, RAMPS.woods, at);
    tree(on, x - 23, GROUND - 1, 5, RAMPS.spring, at);
    tree(on, x - 4, GROUND - 2, 5, RAMPS.blossom, at);
  },
  [Biome.Volcano](on, x, at) {
    peak(on, x - 13, GROUND - 2, 25, 15, RAMPS.basalt, RAMPS.lava, at);
    for (const [dx, y, r] of [
      [-10, 23, 2],
      [-7, 19, 2.6],
      [-2, 15, 3],
    ] as const) {
      on.disc(x + dx, y, r + 1, INK, at[1]);
      on.disc(x + dx, y, r, RAMPS.ash[2], at[1]);
      on.disc(x + dx - 1, y - 1, r * 0.5, RAMPS.ash[3], at[1]);
    }
  },
  [Biome.Ice](on, x, at) {
    peak(on, x - 9, GROUND - 3, 18, 9, RAMPS.ice, RAMPS.snow, at);
    peak(on, x - 19, GROUND - 2, 24, 10, RAMPS.ice, RAMPS.snow, at);
    peak(on, x - 27, GROUND, 12, 4, RAMPS.pine, RAMPS.snow, at);
    peak(on, x - 5, GROUND, 11, 4, RAMPS.pine, RAMPS.snow, at);
  },
};

/** Whoever waits at the end of each land, small. Until they fall, only their shape is known, and their eyes. */
type Paint = (x: number, y: number, r: number, color: Color) => void;
type Stroke = (points: readonly Point[], wide: readonly [number, number], color: Color) => void;
const BOSSES: Readonly<Record<BiomeId, (ball: Paint, limb: Stroke) => { eyes: readonly Point[]; eye: Color }>> = {
  /** The Queen: her nest, her crown and her scythes. */
  [Biome.Forest](ball, limb) {
    const { tick, straw } = RAMPS;
    for (const [x, y, r] of [
      [-9, -3, 3],
      [-4, -5, 5],
      [2, -5, 5],
      [8, -3, 3],
      [-1, -9, 4],
    ] as const)
      ball(x, y, r, tick[2]);
    ball(-5, -6, 2, tick[3]);
    ball(-2, -11, 2, tick[3]);
    limb(
      [
        [0, -11],
        [2, -15],
      ],
      [2, 1.6],
      tick[3],
    );
    for (const [x, tip] of [
      [-1, -4],
      [1, -1],
      [4, 3],
      [6, 7],
    ] as const)
      limb(
        [
          [x, -19],
          [tip, -25],
        ],
        [0.8, 0.5],
        straw[4],
      );
    ball(3, -18, 3, tick[3]);
    limb(
      [
        [3, -13],
        [9, -16],
        [13, -13],
        [13, -9],
      ],
      [1, 0.5],
      straw[4],
    );
    return {
      eyes: [
        [3, -18],
        [5, -18],
      ],
      eye: RAMPS.corn[3],
    };
  },
  /** The Ember: shoulders, chimneys and a low head. */
  [Biome.Volcano](ball, limb) {
    const { linen, ash, lava, basalt } = RAMPS;
    for (const [x, top] of [
      [-7, -20],
      [-2, -25],
      [3, -21],
    ] as const) {
      limb(
        [
          [x, -12],
          [x, top],
        ],
        [1.7, 1.7],
        ash[1],
      );
      ball(x, top, 1, lava[2]);
    }
    ball(-7, -9, 5, ash[3]);
    ball(0, -10, 5, ash[3]);
    ball(-8, -10, 3, linen[3]);
    ball(0, -12, 3, linen[3]);
    limb(
      [
        [-10, -6],
        [-11, -1],
      ],
      [3, 3],
      ash[2],
    );
    limb(
      [
        [4, -6],
        [5, -1],
      ],
      [3, 3],
      ash[2],
    );
    ball(-1, -6, 2, lava[2]);
    ball(8, -11, 4, linen[3]);
    limb(
      [
        [7, -11],
        [11, -11],
      ],
      [1, 1],
      basalt[0],
    );
    return {
      eyes: [
        [8, -11],
        [10, -11],
      ],
      eye: RAMPS.corn[3],
    };
  },
  /** The Hunger: a stag as dark as the night, with a mane of snow, and what it ate alight behind its ribs. */
  [Biome.Ice](ball, limb) {
    const { ice, snow, corn } = RAMPS;
    for (const [x, foot] of [
      [-8, -10],
      [-5, -5],
      [3, 2],
      [6, 7],
    ] as const)
      limb(
        [
          [x, -8],
          [foot, -1],
        ],
        [1.2, 0.7],
        ice[0],
      );
    ball(-6, -11, 4, ice[0]);
    ball(0, -11, 4, ice[0]);
    ball(-1, -10, 1.5, corn[3]);
    limb(
      [
        [-10, -13],
        [1, -14],
      ],
      [1, 1.5],
      snow[3],
    );
    ball(5, -12, 5, snow[2]);
    limb(
      [
        [6, -15],
        [9, -18],
      ],
      [2, 1.8],
      snow[3],
    );
    ball(11, -18, 2, ice[0]);
    limb(
      [
        [11, -18],
        [14, -17],
      ],
      [1.5, 1],
      ice[0],
    );
    for (const [x, tip, y] of [
      [9, 3, -28],
      [10, 13, -29],
    ] as const) {
      limb(
        [
          [x, -20],
          [(x + tip) / 2 + (tip > x ? 2 : -2), -23],
          [tip, y],
        ],
        [0.8, 0.5],
        ice[3],
      );
      limb(
        [
          [(x + tip) / 2 + (tip > x ? 2 : -2), -23],
          [tip + (tip > x ? 5 : -4), -25],
        ],
        [0.7, 0.5],
        ice[3],
      );
    }
    return { eyes: [[12, -18]], eye: corn[4] };
  },
};
function boss(on: Growth, biome: BiomeId, x: number, beaten: boolean, at: Span): void {
  const foot = GROUND - 1,
    late = at[1] - at[0];
  const strokes: (readonly [x: number, y: number, r: number, color: string])[] = [];
  const { eyes, eye } = BOSSES[biome](
    (dx, dy, r, color) => strokes.push([x + dx, foot + dy, r, color]),
    (points, [from, to], color) =>
      lineThrough(points).forEach(([dx, dy], i, { length }) =>
        strokes.push([x + dx, foot + dy, from + ((to - from) * i) / length, color]),
      ),
  );
  for (const [dx, dy, r] of strokes) on.disc(dx, dy, r + 1, beaten ? INK : RAMPS.tick[3], at[0], late);
  for (const [dx, dy, r, color] of strokes) on.disc(dx, dy, r, beaten ? color : RAMPS.tick[0], at[0], late);
  for (const [dx, dy] of eyes) on.dot(x + dx, foot + dy, eye, at[1]);
}

/** Two houses beside the road: walls with no roof until somebody works there, then one of them, and then both. */
function village(on: Growth, x: number, rebuilt: Rebuilt, at: Span): void {
  hill(on, x, 10, VALLEY, at);
  const foot = GROUND - 1;
  for (const [dx, high, stands] of [
    [-4, 5, rebuilt === 'whole'],
    [4, 7, rebuilt !== 'ruins'],
  ] as const) {
    const top = foot - high;
    for (let i = -4; i <= 4; i++) {
      // What is left of a wall is lower at one side.
      const from = stands ? top : foot - Math.max(1, Math.round(high * 0.8 - (i + 4) * 0.45 - (i % 2) * 0.8));
      for (let y = from; y <= foot; y++) {
        const edge = Math.abs(i) === 4 || (!stands && y === from);
        const wall = stands ? RAMPS.linen[i < 0 ? 3 : 2] : RAMPS.shell[i < 0 ? 3 : 2];
        on.dot(x + dx + i, y, edge ? INK : wall, at[1]);
      }
    }
    if (!stands) continue;
    for (let y = -4; y <= 1; y++)
      for (let i = -y - 5; i <= y + 5; i++)
        on.dot(x + dx + i, top + y, Math.abs(i) === y + 5 ? INK : RAMPS.chili[i < 0 ? 3 : 2], at[1]);
    on.dot(x + dx, foot, INK, at[1]);
    on.dot(x + dx, foot - 1, RAMPS.straw[3], at[1]);
  }
}

const ROAD = Array.from({ length: MAP.width - 8 }, (_, i): Point => [i + 4, roadAt(i + 4)]);

/** Lands in order. `beaten`: how many of them are behind, with whoever waited there. */
export function journey(lands: readonly BiomeId[], beaten: number, rebuilt: Rebuilt): Growth {
  const map = new Growth(MAP.width, MAP.height);
  const last = lands.length - 1;
  /** Everything comes out as the root gets there. */
  const when = (x: number, lasts = 0.2): Span => {
    const from = (x / MAP.width) * 0.75;
    return [from, Math.min(1, from + lasts)];
  };
  for (let i = 0; i < last; i++) village(map, villageAt(i), rebuilt, when(villageAt(i)));
  lands.forEach((biome, i) => {
    const x = landAt(i);
    hill(map, x, HILL, FLOORS[biome], when(x - HILL));
    SCENES[biome](map, x, when(x - 10, 0.25));
    boss(map, biome, x + 17, i < beaten, when(x + 17, 0.25));
  });
  map.root({ line: ROAD, wide: [2.6, 1.8], tones: BARK, span: [0, 0.85] });
  return map;
}

/** Behind each land, from the top to the ground. Light, so that the shape of whoever waits is seen. */
const SKIES: Readonly<Record<BiomeId, Tones>> = {
  [Biome.Forest]: [RAMPS.locust[3], RAMPS.locust[4], RAMPS.linen[4]],
  [Biome.Volcano]: [RAMPS.skin[1], RAMPS.skin[2], RAMPS.skin[3]],
  [Biome.Ice]: [RAMPS.wing[1], RAMPS.ice[3], RAMPS.wing[2]],
};
const PRINT = { width: 2 * HILL + 16, top: 5 } as const;

/** One land by itself, for whoever has to choose where to go: a framed print, which comes up from behind something. */
export function vista(biome: BiomeId): Growth {
  const { width, top } = PRINT,
    print = new Growth(width, GROUND + 10),
    { floor, earth } = FLOORS[biome];
  for (let y = top; y < print.height; y++)
    for (let x = 0; x < width; x++) {
      const rim = Math.min(x, width - 1 - x, y - top);
      // Without its corners.
      if (Math.min(x, width - 1 - x) + y - top < 2) continue;
      const ground = y - GROUND + 2 + Math.round(Math.sin(x * 0.11) * 1.2),
        band = ((y - top) / (GROUND - top)) * 3 + dice(x, y) * 0.35;
      const land = ground < 2 ? floor[3] : ground < 6 ? floor[dice(x, y) > 0.7 ? 3 : 2] : earth[2];
      const inside = ground < 0 ? SKIES[biome][Math.min(2, Math.floor(band))] : land;
      print.dot(x, y, rim === 0 ? INK : rim === 1 ? RAMPS.linen[3] : inside, 1 - y / print.height);
    }
  // Over what is already there, they come out with it.
  SCENES[biome](print, width / 2, [1, 1]);
  boss(print, biome, width / 2 + 18, false, [1, 1]);
  return print;
}

/** The flowers of what the beast has walked, up to there. Those from `since` on come out as it goes by. */
export function walked(to: number, since = to): Growth {
  const flowers = new Growth(MAP.width, MAP.height);
  for (const [x, y] of ROAD) {
    if (x % 7 !== 0 || x > to) continue;
    const at = x <= since ? 0 : (x - since) / (to - since);
    const tones = x % 2 ? PINK : GOLD;
    flowers.flower(x, y - 1, 2.4, { petals: 5, tones, heart: RAMPS.straw[4], span: [at, at] });
  }
  return flowers;
}
