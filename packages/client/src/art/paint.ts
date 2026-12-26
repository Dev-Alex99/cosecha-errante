import { PAL, type Drawing } from './drawings.ts';

export type Img = HTMLCanvasElement;

export function canvas(w: number, h: number): [Img, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

export function paint(a: Drawing, swap: Record<string, string> = {}): Img {
  const rows = a.mirror ? a.rows.map((r) => r + Array.from(r).reverse().join('')) : a.rows;
  const w = Math.max(...rows.map((r) => r.length)),
    h = rows.length;
  const [c, g] = canvas(w + 2, h + 2);
  const solid = (x: number, y: number): boolean => rows[y]?.[x] !== undefined && rows[y][x] !== '.';
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      if (solid(x, y)) g.fillStyle = swap[rows[y][x]] ?? PAL[rows[y][x]];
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

export const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

/** Ruido de valor barato y repetible; `wrap` permite mosaicos sin costura. */
export function noise(x: number, y: number, cell: number, wrap = 0): number {
  const fx = x / cell,
    fy = y / cell,
    x0 = Math.floor(fx),
    y0 = Math.floor(fy);
  const m = wrap ? wrap / cell : 0;
  const r = (i: number, j: number): number => {
    if (m) {
      i = ((i % m) + m) % m;
      j = ((j % m) + m) % m;
    }
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + cell * 1274126177;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t: number): number => t * t * (3 - 2 * t);
  const u = s(fx - x0),
    v = s(fy - y0);
  const a = r(x0, y0) * (1 - u) + r(x0 + 1, y0) * u,
    b = r(x0, y0 + 1) * (1 - u) + r(x0 + 1, y0 + 1) * u;
  return a * (1 - v) + b * v;
}

export function raster(w: number, h: number, shade: (x: number, y: number) => [number, number, number] | null): Img {
  const [c, g] = canvas(w, h);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = shade(x, y);
      if (!col) continue;
      const i = (y * w + x) * 4;
      img.data[i] = col[0];
      img.data[i + 1] = col[1];
      img.data[i + 2] = col[2];
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c;
}
