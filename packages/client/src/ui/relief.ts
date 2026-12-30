import { Pattern } from './cloth.ts';
import { dice } from './common.ts';
import { JERSEY_25 } from './fonts.ts';

const LEAF_UP = '.gl gG. e..',
  LEAF_DOWN = 'lg. .Gg ..e',
  BLOOM = '.r. rYr .r.',
  BUD = '.y. yOy .g.';

/** Threads of the letters, from above to below, and the one of their shade. */
export type Tones = readonly [high: string, body: string, low: string, shade: string];
export const RED_TONES: Tones = ['o', 'r', 'R', 'd'];
export const GREEN_TONES: Tones = ['g', 'G', 't', 'e'];
export const MOON_TONES: Tones = ['w', 'Y', 'y', 'a'];

/** The largest letters: in three threads, with their shade and, if asked, some plants that grow on them. */
export function relief(
  p: Pattern,
  text: string,
  x: number,
  y: number,
  tones: Tones,
  { at = 'left', plants = 0 }: { at?: 'left' | 'center'; plants?: number } = {},
): number {
  const own = new Pattern(p.w, p.h);
  const width = own.text(text, JERSEY_25, 41, x, y, '#', at);
  const on = (u: number, v: number): boolean =>
    u >= 0 && v >= 0 && u < p.w && v < p.h && own.cells[v * p.w + u] !== null;
  for (const step of [2, 1])
    for (let v = 0; v < p.h; v++) for (let u = 0; u < p.w; u++) if (on(u, v)) p.dot(u + step, v + step, tones[3]);
  for (let v = 0; v < p.h; v++)
    for (let u = 0; u < p.w; u++) {
      if (!on(u, v)) continue;
      const k = (y - v) / 25 + ((u + v) % 2 ? 0.05 : -0.05);
      p.dot(u, v, tones[k > 0.7 ? 0 : k > 0.28 ? 1 : 2]);
    }
  let last = -9;
  for (let u = 0; u < p.w && plants > 0; u++)
    for (let v = y - 34; v < y; v++) {
      if (!on(u, v) || on(u, v - 1) || !on(u + 1, v) || v > y - 14) continue;
      if (u - last < 8 || dice(u, v, 4) > plants) break;
      last = u;
      const what = [LEAF_UP, BLOOM, LEAF_DOWN, BUD][Math.floor(dice(u, 2) * 4)];
      p.stamp(what, u, v - 3);
      break;
    }
  return width;
}
