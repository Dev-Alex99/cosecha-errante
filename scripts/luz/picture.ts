import type { Page } from 'puppeteer-core';
import type { Session } from '../ver/session.ts';
import type { Rgb } from './color.ts';
import type { Box } from './measure.ts';

/** What the game has drawn, without the interface: a colour for each unit of the world, whatever the camera does. */
export interface Picture {
  /** The corner of the screen, in whole units, and how many of them it shows. */
  x: number;
  y: number;
  width: number;
  height: number;
  rgba: Uint8Array;
}

export function colorAt({ x, y, width, rgba }: Picture, wx: number, wy: number): Rgb {
  const i = ((wy - y) * width + wx - x) * 4;
  return [rgba[i], rgba[i + 1], rgba[i + 2]];
}

declare global {
  interface Window {
    __picture?: { x: number; y: number; width: number; height: number; rgba: Uint8Array<ArrayBuffer> };
  }
}

/** Reads the next frame as soon as it is drawn: later the browser has already thrown it away. */
function readNextFrame(only: Box | null): void {
  window.__ver.drawn = () => {
    window.__ver.drawn = () => {};
    const { view } = window.__ce!;
    const gl = view.app.renderer.gl!;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const pixels = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const corner = view.screenToWorld(0, 0),
      far = view.screenToWorld(innerWidth, innerHeight);
    const scale = w / (far.x - corner.x);
    let x = Math.ceil(corner.x),
      y = Math.ceil(corner.y),
      right = Math.floor(far.x),
      bottom = Math.floor(far.y);
    if (only) {
      [x, y] = [Math.max(x, only.x), Math.max(y, only.y)];
      [right, bottom] = [Math.min(right, only.x + only.width), Math.min(bottom, only.y + only.height)];
    }
    const width = right - x,
      height = bottom - y;
    // Whole pixels at once: one by one, their four bytes took longer than drawing them.
    const units = new Uint8Array(width * height * 4),
      from = new Uint32Array(pixels.buffer),
      to = new Uint32Array(units.buffer);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const px = Math.floor((x + i + 0.5 - corner.x) * scale),
          py = h - 1 - Math.floor((y + j + 0.5 - corner.y) * scale);
        to[j * width + i] = from[py * w + px];
      }
    window.__picture = { x, y, width, height, rgba: units };
  };
}

/** What was read, as text: byte by byte in the page, it took longer than everything else. */
export async function handOver() {
  const { rgba, ...where } = window.__picture!;
  const reader = new FileReader();
  const read = new Promise((resolve) => (reader.onload = resolve));
  reader.readAsDataURL(new Blob([rgba]));
  await read;
  return { ...where, base64: (reader.result as string).split(',')[1] };
}

/** Lets that much time of the game pass and takes a picture of its last frame, whole or only what is in a box. */
export async function takePicture(page: Page, session: Session, ms: number, only: Box | null = null): Promise<Picture> {
  const LAST = 1000 / 60;
  if (ms > LAST) await session.advance(ms - LAST, undefined, 'none');
  await page.evaluate(readNextFrame, only);
  await session.advance(Math.min(ms, LAST));
  const { base64, ...where } = await page.evaluate(handOver);
  return { ...where, rgba: Buffer.from(base64, 'base64') };
}
