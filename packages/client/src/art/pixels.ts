// Pictures as numbers. Nothing here needs a page: a worker paints with it, and the tests.

export type Rgb = [number, number, number];

/** Four numbers for each point, by rows: red, green, blue and how opaque it is. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

export const blank = (width: number, height: number): Picture => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
});

export const hex = (h: string): Rgb => [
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

/** Null where there is nothing. */
export function raster(width: number, height: number, shade: (x: number, y: number) => Rgb | null): Picture {
  const picture = blank(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const color = shade(x, y);
      if (!color) continue;
      const i = (y * width + x) * 4;
      picture.data[i] = color[0];
      picture.data[i + 1] = color[1];
      picture.data[i + 2] = color[2];
      picture.data[i + 3] = 255;
    }
  return picture;
}

/** Puts one over another. What it has nothing of stays as it was. */
export function stamp(on: Picture, what: Picture, x: number, y: number): void {
  for (let v = Math.max(0, -y); v < what.height && y + v < on.height; v++)
    for (let u = Math.max(0, -x); u < what.width && x + u < on.width; u++) {
      const from = (v * what.width + u) * 4;
      if (what.data[from + 3] === 0) continue;
      on.data.set(what.data.subarray(from, from + 4), ((y + v) * on.width + x + u) * 4);
    }
}
