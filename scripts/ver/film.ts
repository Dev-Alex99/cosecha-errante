import { PNG } from 'pngjs';

/** Pixels from the top, four bytes each. */
export interface Still {
  width: number;
  height: number;
  data: Uint8Array;
}

/** What is different between two pictures. */
export interface Change {
  pixels: number;
  /** The most that a channel changes, of 255. */
  most: number;
  box: { left: number; top: number; right: number; bottom: number };
  /** The place where most changes, enlarged. From the top: the base, this copy, and what changes, in red. */
  png: Buffer;
}

declare global {
  interface Window {
    /** Fingerprint of the last frame. */
    __film: string;
  }
}

/**
 * Reads each frame as soon as it is drawn, before the browser throws it away. The page keeps the last one for
 * `handOver`, and only its fingerprint travels. It goes to the page as source text, like the bench.
 */
export function startFilm(): void {
  const gl = window.__ce!.view.app.renderer.gl!;
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  const rgba = new Uint8Array(width * height * 4),
    pixels = new Uint32Array(rgba.buffer);
  window.__picture = { x: 0, y: 0, width, height, rgba };
  window.__ver.drawn = () => {
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    // One pixel that changes always changes both numbers.
    let a = width,
      b = height;
    for (const pixel of pixels) {
      a = Math.imul(a ^ pixel, 0x9e3779b1);
      a ^= a >>> 15;
      b = Math.imul(b ^ pixel, 0x85ebca6b);
      b ^= b >>> 13;
    }
    window.__film = `${a} ${b}`;
  };
}

/** WebGL gives the rows from the bottom. */
export function upright({ width, height, data }: Still): Still {
  const out = new Uint8Array(data.length);
  for (let y = 0; y < height; y++)
    out.set(data.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
  return { width, height, data: out };
}

export function encode({ width, height, data }: Still): Buffer {
  const png = new PNG({ width, height });
  png.data.set(data);
  // The canvas is opaque on the screen, whatever it has in its fourth channel.
  for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;
  return PNG.sync.write(png);
}

const WINDOW = { width: 320, height: 200 };
const ZOOM = 2;
const GAP = 6;
/** To find where most changes. */
const CELL = 40;

/** Null if they are the same picture. */
export function changeBetween(base: Still, here: Still): Change | null {
  const { width, height } = here;
  if (base.width !== width || base.height !== height)
    throw new Error(`la base dibuja a ${base.width}x${base.height} y esta copia a ${width}x${height}`);
  const box = { left: width, top: height, right: 0, bottom: 0 };
  const differs = new Uint8Array(width * height);
  const cells = new Map<number, number>();
  let pixels = 0,
    most = 0;
  for (let i = 0; i < differs.length; i++) {
    let far = 0;
    for (let c = i * 4; c < i * 4 + 4; c++) far = Math.max(far, Math.abs(base.data[c] - here.data[c]));
    if (far === 0) continue;
    const x = i % width,
      y = Math.floor(i / width);
    differs[i] = 1;
    pixels++;
    most = Math.max(most, far);
    box.left = Math.min(box.left, x);
    box.top = Math.min(box.top, y);
    box.right = Math.max(box.right, x);
    box.bottom = Math.max(box.bottom, y);
    const cell = Math.floor(y / CELL) * width + Math.floor(x / CELL);
    cells.set(cell, (cells.get(cell) ?? 0) + 1);
  }
  if (pixels === 0) return null;

  const [busiest] = [...cells].reduce((a, b) => (b[1] > a[1] ? b : a));
  const seen = { width: Math.min(WINDOW.width, width), height: Math.min(WINDOW.height, height) };
  const from = (cell: number, size: number, all: number): number =>
    Math.max(0, Math.min(all - size, (cell + 0.5) * CELL - size / 2));
  const left = from(busiest % width, seen.width, width),
    top = from(Math.floor(busiest / width), seen.height, height);
  const sheet: Still = {
    width: seen.width * ZOOM,
    height: (seen.height * ZOOM + GAP) * 3 - GAP,
    data: new Uint8Array(),
  };
  sheet.data = new Uint8Array(sheet.width * sheet.height * 4);
  [base, here, null].forEach((picture, panel) => {
    for (let v = 0; v < seen.height * ZOOM; v++)
      for (let u = 0; u < sheet.width; u++) {
        const i = (top + Math.floor(v / ZOOM)) * width + left + Math.floor(u / ZOOM);
        const to = ((panel * (seen.height * ZOOM + GAP) + v) * sheet.width + u) * 4;
        for (let c = 0; c < 3; c++)
          sheet.data[to + c] = picture
            ? picture.data[i * 4 + c]
            : differs[i]
              ? [255, 40, 40][c]
              : here.data[i * 4 + c] / 4;
      }
  });
  return { pixels, most, box, png: encode(sheet) };
}
