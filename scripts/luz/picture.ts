import type { Page } from 'puppeteer-core';
import type { Session } from '../ver/session.ts';
import type { Rgb } from './color.ts';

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
    __picture?: { x: number; y: number; width: number; height: number; base64: string };
  }
}

/** Reads the next frame as soon as it is drawn: later the browser has already thrown it away. */
function readNextFrame(): void {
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
    const x = Math.ceil(corner.x),
      y = Math.ceil(corner.y),
      width = Math.floor(far.x) - x,
      height = Math.floor(far.y) - y;
    const units = new Uint8Array(width * height * 4);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const px = Math.floor((x + i + 0.5 - corner.x) * scale),
          py = h - 1 - Math.floor((y + j + 0.5 - corner.y) * scale);
        const from = (py * w + px) * 4;
        units.set(pixels.subarray(from, from + 4), (j * width + i) * 4);
      }
    let text = '';
    for (let i = 0; i < units.length; i += 8192) text += String.fromCharCode(...units.subarray(i, i + 8192));
    window.__picture = { x, y, width, height, base64: btoa(text) };
  };
}

/** Lets that much time of the game pass and takes a picture of its last frame. */
export async function takePicture(page: Page, session: Session, ms: number): Promise<Picture> {
  const LAST = 1000 / 60;
  if (ms > LAST) await session.advance(ms - LAST);
  await page.evaluate(readNextFrame);
  await session.advance(Math.min(ms, LAST));
  const { base64, ...where } = (await page.evaluate(() => window.__picture))!;
  return { ...where, rgba: Buffer.from(base64, 'base64') };
}
