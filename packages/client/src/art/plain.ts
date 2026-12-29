import { INK, SHADOW, SIGNS } from './palette.ts';
import { canvas, type Img } from './paint.ts';
import type { Outline } from './sheet.ts';

// How an entity looks before its drawings arrive.

type Shape = Pick<Outline, 'body' | 'rows'>;

/** How it warns of a blow, whatever it is: low and wide, until the blow lands. */
const CROUCH = { width: 1.25, height: 0.6 };

/** The same feet in the same place. */
export function crouched({ body: [left, top, width, height], rows }: Shape): Shape {
  const wide = (n: number): number => Math.round(n * CROUCH.width),
    low = Math.round(height * CROUCH.height);
  const lines = Array.from({ length: low }, (_, y) => Math.floor(y / CROUCH.height) * 2);
  return {
    body: [wide(left), top + height - low, wide(width), low],
    rows: lines.flatMap((at) => [wide(rows[at]), wide(rows[at + 1])]),
  };
}

/** Whoever has no drawing yet: its silhouette, its colour and, if it is not a shot, the eyes. */
export function plainBody({ body: [, , width, height], rows }: Shape, color: string): Img {
  const [c, g] = canvas(width, height);
  const line = (y: number): [from: number, to: number] => {
    const [from = 0, size = 0] = y < 0 ? [] : rows.slice(y * 2, y * 2 + 2);
    return [from, from + size];
  };
  for (let y = 0; y < height; y++) {
    const near = [line(y - 1), line(y), line(y + 1)];
    const [from, to] = near[1];
    g.fillStyle = INK;
    g.fillRect(from, y, to - from, 1);
    // What has some of it on every side. The rest is the contour.
    const inside = Math.max(...near.map(([start]) => start), from + 1),
      end = Math.min(...near.map(([, stop]) => stop), to - 1);
    g.fillStyle = color;
    if (end > inside) g.fillRect(inside, y, end - inside, 1);
  }
  if (width < 20) return c;
  const y = Math.round(height * 0.35),
    [from, to] = line(y);
  g.fillStyle = SIGNS.eye;
  for (const x of [0.55, 0.75]) g.fillRect(Math.round(from + (to - from) * x), y, 2, 2);
  return c;
}

/** The shadow of whoever has no drawing yet. */
export function plainShadow(width: number, height: number): Img {
  const [c, g] = canvas(width, height);
  g.fillStyle = SHADOW;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5 - height / 2) / (height / 2),
      half = Math.round((width / 2) * Math.sqrt(1 - v * v));
    g.fillRect(width / 2 - half, y, half * 2, 1);
  }
  return c;
}
