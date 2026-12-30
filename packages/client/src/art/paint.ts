import { PAL, type Drawing } from './drawings.ts';
import type { Picture } from './pixels.ts';

export type Img = HTMLCanvasElement;

/** With `willReadFrequently` it stays away from the graphics card: reading from there waits for all it has to draw. */
export function canvas(w: number, h: number, how?: CanvasRenderingContext2DSettings): [Img, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', how)!];
}

export function paint(a: Drawing): Img {
  const { rows } = a;
  const w = Math.max(...rows.map((r) => r.length)),
    h = rows.length;
  const [c, g] = canvas(w + 2, h + 2);
  const solid = (x: number, y: number): boolean => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) g.fillStyle = PAL[rows[y][x]];
      else if (a.outline !== false && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)))
        g.fillStyle = PAL.k;
      else continue;
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  return c;
}

export function radial(size: number, stops: [number, string][]): Img {
  const [c, g] = canvas(size, size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function onCanvas({ width, height, data }: Picture): Img {
  const [c, g] = canvas(width, height);
  g.putImageData(new ImageData(data, width, height), 0, 0);
  return c;
}
