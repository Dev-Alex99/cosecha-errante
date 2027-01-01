import { INK, RAMPS } from '../art/palette.ts';
import { Growth, type Tones } from './brush.ts';
import { still } from './living.ts';

// What everything that comes out of the beast is made of: the colours of each thing, its flowers and the leaves on which
// it is written.

const { chili, corn, heart, hide, leaf, linen, locust, locustWing, pumpkin, root, shell, snow, straw, tick } = RAMPS;

export const BARK: Tones = root;
export const VINE: Tones = leaf;
/** Without its bark: the lightest thing on the screen, for the letters. */
export const PALE: Tones = [root[2], linen[3], linen[4], linen[4]];
/** Where the sap no longer gets to. */
export const DRY: Tones = [shell[0], shell[1], linen[1], linen[2]];
export const LIFE: Tones = heart;
export const FOOD: Tones = corn;
export const HURT: Tones = [pumpkin[0], pumpkin[1], pumpkin[2], pumpkin[3]];
/** The colour of each player, as `PLAYER_COLORS`. */
export const TEAM: readonly Tones[] = [
  [snow[0], snow[1], snow[2], snow[3]],
  [straw[1], straw[2], straw[3], straw[4]],
  [linen[1], linen[3], linen[4], linen[4]],
  [locust[0], locust[1], locust[2], locust[3]],
];
/** A light over a root: all of it is the same. */
export const lightOf = (color: string): Tones => [color, color, color, color];

export const PINK: Tones = [...locustWing, linen[4]];
export const GOLD: Tones = straw.slice(1);
export const RED: Tones = chili.slice(1);
export const BLUE: Tones = locust.slice(1);
export const CREAM = linen[4];

/** A flower alone in its picture. */
export function flowerOf(radius: number, tones: Tones, petals: number, middle: string = straw[4]): Growth {
  const side = 2 * Math.ceil(radius) + 3,
    at = (side - 1) / 2;
  return new Growth(side, side).flower(at, at, radius, { petals, tones, heart: middle });
}

/** Where the night will find the beast. */
export function moon(radius: number): Growth {
  const side = 2 * Math.ceil(radius) + 3,
    at = (side - 1) / 2;
  const picture = new Growth(side, side);
  picture.disc(at, at, radius + 1, INK);
  picture.disc(at, at, radius, tick[1]);
  picture.disc(at - radius * 0.1, at + radius * 0.1, radius * 0.72, straw[4]);
  picture.disc(at + radius * 0.35, at - radius * 0.3, radius * 0.62, tick[1]);
  return picture;
}

/** The beast, as small as it goes along its way. */
export const walker = (): Growth =>
  new Growth(15, 9).stamp(
    `...kkkkkkk.....
     ..kgygrgykkk...
     .knanananktek..
     knanananakttttk
     kananananktttk.
     kNNNNNNNNNkkk..
     .kttkkkttk.....
     .kkk...kkk.....`,
    0,
    0,
    {
      k: INK,
      g: leaf[2],
      y: straw[3],
      r: locustWing[1],
      n: root[2],
      a: root[1],
      N: root[0],
      t: hide[3],
      e: straw[4],
    },
  );

/** As on the hat of each player: see `mark`, in art/drawings/player.ts. */
const SHAPES = [
  '.kkk. kkkkk kkkkk kkkkk .kkk.',
  '..k.. ..k.. .kkk. .kkk. kkkkk',
  'kkkkk kkkkk kkkkk kkkkk kkkkk',
  '..k.. .kkk. kkkkk .kkk. ..k..',
];
/** Of the colour of a player, 13 x 12. */
export function bow(on: Growth, x: number, y: number, player: number): Growth {
  const [dark, middle, light, shine] = TEAM[player];
  return on.stamp(
    `..kkk...kkk..
     .kwllk.kwllk.
     .kldllkllmlk.
     .kldmkwkmdlk.
     .kmmmklkmmmk.
     ..kkkmlmkkk..
     ..klmkkklmk..
     .klmk...klmk.
     .klmk...klmk.
     klmk.....klmk
     kmkmk...kmkmk
     .k.k.....k.k.`,
    x,
    y,
    { k: INK, d: dark, m: middle, l: light, w: shine },
  );
}
/** That of a player, 17 x 12: its band is of their colour. */
export function hat(on: Growth, x: number, y: number, player: number): Growth {
  const [band, , light] = TEAM[player];
  return on
    .stamp(
      `.....kkkkkkk.....
       ....khhllllsk....
       ...khhllllllsk...
       ...khllllllssk...
       ...khllllllssk...
       ...khllllllssk...
       ...kllllllssdk...
       ...kbbbbbbbBBk...
       .kkkBBBBBBBBBkkk.
       khhhlllllllllsssk
       ksssssssssssddddk
       .kkkkkkkkkkkkkkk.`,
      x,
      y,
      { k: INK, h: straw[4], l: straw[3], s: straw[2], d: straw[1], b: light, B: band },
    )
    .stamp(SHAPES[player], x + 6, y + 2, { k: INK });
}

/** The colour of each letter of the small drawing of a crop. See `CropCard`. */
export const BEAD_COLORS = {
  y: straw[3],
  Y: straw[4],
  a: straw[2],
  o: pumpkin[3],
  O: pumpkin[4],
  p: pumpkin[2],
  r: chili[2],
  R: chili[1],
  s: chili[3],
  g: leaf[2],
  l: leaf[3],
} as const;
/** A place of the store, with what there is in it, or with all of it under the ice. */
export function bead(rows: string, iced = false): Growth {
  const picture = new Growth(13, 13);
  picture.disc(6, 6, 6, INK);
  picture.disc(6, 6, 5, rows ? leaf[1] : hide[0]);
  picture.stamp(rows, 3, 3, BEAD_COLORS);
  if (iced)
    for (const [x, y, wide] of FROSTED)
      for (let i = 0; i < wide; i++) picture.dot(x + i, y - i, RAMPS.ice[i % 2 ? 4 : 3]);
  return picture;
}
/** Where the ice shines on a bead: from where and how long. */
const FROSTED = [
  [2, 5, 4],
  [2, 8, 7],
  [4, 9, 6],
  [7, 10, 4],
] as const;

/** The ends of a leaf and what is repeated between them, in its pixels. style.css cuts it in the same places. */
const LEAF = { end: 17, edge: 9, middle: 17 } as const;
/** How far in it starts in each row, from its tip. */
const TIP = [16, 13, 10, 7, 5, 3, 2, 1, 0];

/** One on which something is written: the browser makes it as large as that. `edge`, `body`, `lit`, `rim` and `vein`. */
function leafOf([edge, body, lit, rim, vein]: readonly string[]): string {
  const width = 2 * LEAF.end + LEAF.middle,
    height = 2 * LEAF.edge + LEAF.middle;
  const isIn = (x: number, y: number): boolean => {
    const inset = TIP[Math.min(y, height - 1 - y)] ?? 0;
    return y >= 1 && y < height - 1 && x > inset && x < width - 1 - inset;
  };
  const picture = new Growth(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!isIn(x, y)) {
        if (isIn(x - 1, y) || isIn(x + 1, y) || isIn(x, y - 1) || isIn(x, y + 1)) picture.dot(x, y, INK);
        continue;
      }
      const veined = (x + y) % LEAF.middle === 0 && y > 3;
      const color = !isIn(x, y - 1) ? rim : !isIn(x, y + 1) ? edge : veined ? vein : y < LEAF.edge ? lit : body;
      picture.dot(x, y, color);
    }
  return `url(${still(picture).toDataURL()})`;
}

/** Those that style.css puts behind what is written. */
const LEAVES = {
  '--leaf': [hide[0], leaf[0], hide[1], hide[2], hide[0]],
  '--leaf-lit': [leaf[0], leaf[1], leaf[1], leaf[3], leaf[0]],
  '--leaf-red': [chili[0], heart[0], heart[1], heart[3], chili[0]],
} as const;
/** It stops after each one: see `growLimbs`. */
export function* layLeaves(): Generator<void, void> {
  for (const [name, colors] of Object.entries(LEAVES)) {
    document.documentElement.style.setProperty(name, leafOf(colors));
    yield;
  }
}
