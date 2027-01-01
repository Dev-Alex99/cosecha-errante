import { Growth, dice, lineThrough, type Point, type Tones } from './brush.ts';

/** Strokes of each letter, in a box 14 high. The first number is how wide it is; `!` before a stroke: with corners. */
const LETTERS: Readonly<Record<string, string>> = {
  A: '10|!0,14 5,0 10,14|2.2,9.4 5,8.8 7.8,9.4',
  B: '9|0.4,0 0,7 0.4,14|0.4,0.2 6,0.4 8,3.4 5.6,6.4 0.6,6.8|4,6.8 8.4,8 9,10.6 6.6,13.7 0.4,14',
  C: '9.5|9.2,2.4 6,0 2,1.4 0,7 2,12.6 6,14 9.5,11.6',
  D: '9.5|0.4,0 0,7 0.4,14|0.4,0.2 6,1 9.5,7 6,13 0.4,14',
  E: '8.8|8.4,0.9 4.4,0 0.8,1 0,7 0.8,13 4.4,14 8.8,13|0.2,7 3.4,6.4 6.8,6.8',
  F: '8.4|8.4,0.6 4,0 0.6,0.9 0.2,7 0,14|0.2,7 3.4,6.4 6.6,6.8',
  G: '9.5|9.2,2.4 6,0 2,1.4 0,7 2,12.6 6,14 9,12 9.3,8.2 5.6,8',
  H: '9|0.3,0 0,7 0.3,14|9,0 9.2,7 8.8,14|0.2,7 4.6,6.3 9,6.9',
  I: '1.6|0.9,0 0.7,7 0.9,14',
  J: '6.6|6.2,0 6.4,8 5.2,12.8 2.6,14 0,12.2',
  K: '9|0.3,0 0,7 0.3,14|8.4,0 5,4.6 0.6,8|3.4,6.4 6,10 9,14',
  L: '8.2|0.6,0 0.2,7 0.6,13 4,14 8.2,13.2',
  M: '12|!0,14 0.8,0.4 6,9 11.2,0.4 12,14',
  N: '9.4|!0,14 0.2,0.3 9.2,13.7 9.4,0',
  O: '10|5,0 1.4,1.9 0,7 1.4,12.1 5,14 8.6,12.1 10,7 8.6,1.9 5,0',
  P: '8.6|0.4,0 0,7 0.4,14|0.4,0.2 5.8,0.5 8.6,4.2 5.8,7.8 0.4,8.2',
  Q: '10|5,0 1.4,1.9 0,7 1.4,12.1 5,14 8.6,12.1 10,7 8.6,1.9 5,0|6,10 8,13 10.4,14.6',
  R: '9|0.4,0 0,7 0.4,14|0.4,0.2 5.8,0.5 8.4,4 5.8,7.4 0.4,7.8|4,7.8 6.4,10.6 9,14',
  S: '8.8|8.4,2.2 5.4,0 1.6,1 0.7,3.9 4.4,6.8 8.3,9.8 7.7,12.9 4,14 0,12',
  T: '9.6|0,1 4.8,0 9.6,1|4.8,0.2 5,7 4.7,14',
  U: '9.4|0.2,0 0.1,8 1.5,12.8 4.7,14 7.9,12.8 9.3,8 9.2,0',
  V: '9.6|!0,0 4.8,14 9.6,0',
  W: '13|!0,0 3,14 6.5,4 10,14 13,0',
  X: '9|!0.2,0 9,14|!8.8,0 0,14',
  Y: '9.4|!0,0 4.7,7.4 9.4,0|4.7,7.4 4.9,11 4.7,14',
  Z: '9|!0.4,0.4 8.8,0.4 0.2,13.6 9,13.6',
  0: '8.6|4.3,0 1.1,2 0,7 1.1,12 4.3,14 7.5,12 8.6,7 7.5,2 4.3,0',
  1: '4.4|0,3 2.6,1.6 4,0 4,7 4,14',
  2: '8.2|0.4,3 2.4,0.3 5.8,0.2 7.8,3 6.6,6.8 0.3,13.6 4,13.8 8.2,13.4',
  3: '8|0.4,1.6 4,0 7.4,1.6 7,5 3.4,6.6|3.4,6.6 7.4,7.8 8,11 5,14 0,12.6',
  4: '9|7,14 6.8,7 6.8,0 3,5.6 0,9.6 4,10 9,9.7',
  5: '8|7.6,0.4 1.4,0.5 0.8,6 4.4,5.4 7.8,8 7.4,12.2 3.8,14 0,12.4',
  6: '8.2|7.2,1 3.8,1.6 0.6,6.6 0.6,11.6 4,14 7.8,11.8 7.4,7.8 4,6.6 0.8,8.8',
  7: '8|0.2,0.6 7.8,0.4 5,7 3,14',
  8: '8.2|4,6.4 1,4.6 1.2,1.2 4.1,0 7,1.2 7.2,4.6 4,6.4 0.4,9 0.8,12.8 4.1,14 7.4,12.8 7.8,9 4,6.4',
  9: '8.2|7.6,5.2 4.2,7.4 0.8,5.8 0.6,2 4,0 7.4,1.8 7.8,6 6.4,11.4 3,14',
  '!': '1.6|0.8,0 0.8,5 0.8,9|0.8,13 0.8,14',
  '¡': '1.6|0.8,5 0.8,10 0.8,14|0.8,0 0.8,1',
  ' ': '4.6|',
};
/** What goes over a letter, once it is taken apart from it. */
const MARKS: Readonly<Record<string, string>> = {
  '\u0301': '3.8,-2.4 6.4,-5',
  '\u0303': '1.4,-2.6 3.4,-4.4 5.8,-2.8 8,-4.6',
};
const HIGH = 14;
/** The smallest that a unit of the letters may be, in pixels. */
const LEAST = 0.9;
/** Over the letters, for the marks and for what sprouts there, and at each side. In units of the letters. */
const OVER = 7,
  BESIDE = 4;
/** Around the marks nothing sprouts, or the letter would be read without them. In units of the letters. */
const CLEAR = 7;
/** What a stroke takes to grow, when each letter starts after the one before it, and each stroke of a letter. */
const GROWS = 0.45,
  NEXT_LETTER = 0.055,
  NEXT_STROKE = 0.1;

interface Glyph {
  wide: number;
  strokes: string[];
  /** The middle of what goes over it. */
  mark?: Point;
  /** Half of a 4 is a 1. */
  isNumber: boolean;
}

export function glyphsOf(text: string): Glyph[] {
  const glyphs: Glyph[] = [];
  for (const c of text.toUpperCase().normalize('NFD')) {
    const mark = MARKS[c];
    if (mark) {
      const under = glyphs.at(-1);
      if (!under) continue;
      under.strokes.push(mark);
      const ends = mark.split(' ').map((p) => p.split(',').map(Number));
      under.mark = [(ends[0][0] + ends.at(-1)![0]) / 2, (ends[0][1] + ends.at(-1)![1]) / 2];
      continue;
    }
    if (!(c in LETTERS)) throw new Error(`nobody has carved "${c}"`);
    const [wide, ...strokes] = LETTERS[c].split('|');
    glyphs.push({ wide: Number(wide), strokes: strokes.filter(Boolean), isNumber: /\d/.test(c) });
  }
  return glyphs;
}

export interface Wood {
  tones: Tones;
  /** Of what sprouts from it. */
  leaves: Tones;
  petals: Tones;
}

/**
 * Some words made of roots, for a title: they are carved in capitals and with nothing but letters, numbers and
 * exclamation marks. At most as wide as asked, in pixels, and with letters of `high` or less. Null if there they would
 * be too small to be read.
 */
export function carve(text: string, { tones, leaves, petals }: Wood, high: number, widest: number): Growth | null {
  const glyphs = glyphsOf(text);
  const GAP = 4;
  const units = glyphs.reduce((sum, { wide }) => sum + wide + GAP, -GAP) + 2 * BESIDE;
  const size = Math.min(high / HIGH, widest / units);
  if (size < LEAST) return null;
  const thick = Math.max(1.2, size * 1.05);
  const picture = new Growth(units * size, (HIGH + OVER + 3) * size);
  const last = (glyphs.length - 1) * NEXT_LETTER + 3 * NEXT_STROKE + GROWS;
  let left = BESIDE;
  const marks: Point[] = [];
  for (const { wide, mark } of glyphs) {
    if (mark) marks.push([(left + mark[0]) * size, (OVER + mark[1]) * size]);
    left += wide + GAP;
  }
  const isClear = (x: number, y: number): boolean => marks.every(([a, b]) => Math.hypot(a - x, b - y) > CLEAR * size);
  left = BESIDE;
  glyphs.forEach(({ wide, strokes, isNumber }, i) => {
    strokes.forEach((stroke, k) => {
      const straight = stroke.startsWith('!');
      const points = stroke
        .replace('!', '')
        .split(' ')
        .map((p) => p.split(',').map(Number))
        .map(([x, y]): Point => [(left + x) * size, (OVER + y) * size]);
      const from = i * NEXT_LETTER + (isNumber ? 0 : k * NEXT_STROKE),
        to = from + GROWS;
      const line = lineThrough(points, straight);
      picture.root({ line, wide: [thick, thick * 0.78], tones, span: [from / last, to / last], whole: isNumber });
      // What sprouts from it, near its ends: so it can always be read.
      for (const end of [0, 1]) {
        const roll = (n: number): number => dice(i * 7 + k, end * 10 + n);
        if (roll(0) < 0.42) continue;
        const [x, y] = line[Math.floor((end ? 0.88 + roll(1) * 0.1 : 0.04 + roll(1) * 0.1) * (line.length - 1))];
        if (!isClear(x, y)) continue;
        const at = (end ? to : from + 0.12) / last,
          span = [at, Math.min(1, at + 0.12)] as const;
        if (end && roll(2) > 0.78)
          picture.flower(x, y, size * 1.7, { petals: 5, tones: petals, heart: petals[3], span });
        else picture.leaf(x, y, (roll(3) - 0.5) * 2.4 - (roll(4) > 0.5 ? Math.PI : 0), size * 2.6, leaves, span);
      }
    });
    left += wide + GAP;
  });
  return picture;
}
