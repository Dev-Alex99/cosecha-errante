import { INK, RAMPS, SIGNS } from './palette.ts';
import { film, type Pose } from './parts.ts';
import type { ClipDrawing } from './drawing.ts';
import type { Sketch } from './sketch.ts';

// «¡Justo a tiempo!», which comes out of the ground letter by letter. Drawn, and not written by the browser, because it is
// in the world, over the plant that somebody has just saved.

const GOLD = { a: RAMPS.corn[4], b: RAMPS.corn[3], c: RAMPS.corn[2] };
/** Lighter at the top, as whatever the light of the game touches. */
const LETTERS = {
  '¡': 'aa aa .. bb bb bb bb cc cc',
  '!': 'aa aa bb bb bb bb .. cc cc',
  J: '...aa ...aa ...bb ...bb ...bb bb.bb bb.bb ccccc .ccc.',
  U: 'aa..aa aa..aa bb..bb bb..bb bb..bb bb..bb bb..bb cccccc .cccc.',
  S: '.aaaa. aaaaaa bb.... bbbbb. .bbbbb ....bb bb..bb cccccc .cccc.',
  T: 'aaaaaa aaaaaa ..bb.. ..bb.. ..bb.. ..bb.. ..bb.. ..cc.. ..cc..',
  O: '.aaaa. aaaaaa bb..bb bb..bb bb..bb bb..bb bb..bb cccccc .cccc.',
  A: '.aaaa. aaaaaa bb..bb bb..bb bbbbbb bbbbbb bb..bb cc..cc cc..cc',
  I: 'aa aa bb bb bb bb bb cc cc',
  E: 'aaaaaa aaaaaa bb.... bbbbb. bbbbb. bb.... bb.... cccccc cccccc',
  M: 'aa...aa aaa.aaa bbbbbbb bbbbbbb bb.b.bb bb...bb bb...bb cc...cc cc...cc',
  P: 'aaaaa. aaaaaa bb..bb bb..bb bbbbbb bbbbb. bb.... cc.... cc....',
  ' ': '... ... ... ... ... ... ... ... ...',
} as const;
const HIGH = 9;
const WORDS = Array.from('¡JUSTO A TIEMPO!', (letter) => LETTERS[letter as keyof typeof LETTERS]);
const WIDE = WORDS.map((rows) => rows.indexOf(' ') + 2);
const ALL = WIDE.reduce((sum, wide) => sum + wide, 0);

/** Pixels under its place at each moment of its jump: it goes past it and falls back. */
const JUMP = [34, 14, 2, -5, -3, 0];
/** Moments between two letters, and how many it takes for all of them to be there. */
const APART = 0.35;
const LAST = Math.ceil(WORDS.length * APART) + JUMP.length - 2;

/** Its middle goes to that point. */
export function cheer(blank: () => Sketch, x: number, y: number): ClipDrawing {
  /** `t`: moments since the first letter left. */
  const words = (t: number): Sketch => {
    const on = blank();
    let left = x - ALL / 2;
    WORDS.forEach((rows, i) => {
      const under = JUMP[Math.min(JUMP.length - 1, Math.floor(t - i * APART))];
      if (under !== undefined) on.stamp(rows, GOLD, left, y - (HIGH >> 1) + under);
      left += WIDE[i];
    });
    return on;
  };
  const still = (): Sketch => words(LAST);
  /** A light goes by, leaning. */
  const shines = (part: number): Sketch => {
    const at = x + (part - 0.5) * ALL;
    return still().repaint((color, px, py) => (Math.abs(px + (py - y) / 2 - at) < 5 ? SIGNS.flash : color));
  };
  /** It breaks from the ends to the middle. */
  const breaks = (part: number): Sketch =>
    still().repaint((color, px, py) => {
      const grain = ((px * 7 + py * 13) % 10) / 10;
      return grain + Math.abs(px - x) / ALL < part ? null : color;
    });

  const jumps = Array.from({ length: LAST }, (_, t) => words(t));
  const poses = [...jumps, shines(0.15), shines(0.5), shines(0.85), still(), breaks(0.6), breaks(1)];
  return film(
    poses.map((glow): Pose => ({ glow: glow.contour(INK) })),
    { ticks: [...jumps.map(() => 1.2), 1.5, 1.5, 1.5, 20, 2, 2], outline: false },
  );
}
