import type { Growth } from './brush.ts';

/** Those that are growing or going back now. Nobody else costs anything in a frame. */
const moving = new Set<Living>();

/** The pixels of the page that each corner needs for what is read there. `pixel`: how many one of its drawings takes. */
export const cornerOf = (pixel: number): number => 205 * Math.max(1, pixel / 2);

export const isCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What only adorns cannot stop the game: it says what has failed, as any other error, and is left out. */
export function adorn<T>(draw: () => T): T | undefined {
  try {
    return draw();
  } catch (error) {
    reportError(error);
    return undefined;
  }
}

/** A canvas as large as what it shows. style.css says how much a pixel of these takes: `--px`. */
function canvasOf({ width, height }: Growth): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = width;
  el.height = height;
  el.className = 'grown';
  el.style.setProperty('--w', String(width));
  el.style.setProperty('--h', String(height));
  return el;
}

/** All of it, as a canvas takes it. */
export function pixelsOf(growth: Growth): ImageData {
  const image = new ImageData(growth.width, growth.height);
  growth.show(1, new Uint32Array(image.data.buffer));
  return image;
}
/** One that is always whole. */
export function still(growth: Growth): HTMLCanvasElement {
  const el = canvasOf(growth);
  el.getContext('2d')!.putImageData(pixelsOf(growth), 0, 0);
  return el;
}

/** Something on the page that comes out of the beast, and goes back into it. */
export class Living {
  readonly el: HTMLCanvasElement;
  private readonly growth: Growth;
  private readonly g: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  /** How much of it is out, from 0 to 1, where it goes, and how much of it each second. */
  private t = 0;
  private to = 0;
  private pace = 1;
  private wait = 0;

  /** It starts with nothing out. */
  constructor(growth: Growth) {
    this.growth = growth;
    this.el = canvasOf(growth);
    this.g = this.el.getContext('2d')!;
    this.image = new ImageData(growth.width, growth.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  /** It comes out, or goes back, in those seconds, after waiting for some. At once for whoever asks for calm. */
  turn(out: boolean, seconds = 0.5, wait = 0): void {
    this.to = Number(out);
    this.pace = 1 / seconds;
    this.wait = wait;
    if (isCalm()) {
      this.t = this.to;
      this.paint();
    } else if (this.t !== this.to) moving.add(this);
  }

  /** It comes out from the start. */
  sprout(seconds: number, wait = 0): void {
    this.t = 0;
    this.paint();
    this.turn(true, seconds, wait);
  }

  step(dt: number): void {
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    const { t, to } = this;
    this.t = to > t ? Math.min(to, t + dt * this.pace) : Math.max(to, t - dt * this.pace);
    if (this.t === to) moving.delete(this);
    this.paint();
  }

  private paint(): void {
    // Fast at first, as whatever pushes its way out.
    this.growth.show(1 - (1 - this.t) ** 2, this.pixels);
    this.g.putImageData(this.image, 0, 0);
  }
}

/** Seconds that it takes to go back to where it came from. */
const LEAVES = 0.5;
/** All that has grown in `box` goes back, over whatever comes next, and nothing is left in it. */
export function withdraw(box: HTMLElement, grown: Iterable<Living>): void {
  const px = getComputedStyle(box).getPropertyValue('--px'),
    leaving = document.createElement('div');
  leaving.className = 'roots leaving';
  leaving.style.setProperty('--px', px);
  leaving.append(...box.childNodes);
  if (isCalm()) return;
  document.body.append(leaving);
  for (const one of grown) one.turn(false, LEAVES);
  setTimeout(() => leaving.remove(), LEAVES * 1000);
}

/** Seconds of all that grows: on a slow machine, fewer than those that go by. */
let clock = 0;
export const growingFor = (): number => clock;

const waiting: (() => void)[] = [];
/** What is not going to be seen yet is drawn in the next frames, one in each: all at once would not fit in one. */
export const soon = (draw: () => void): void => void waiting.push(draw);

/** Once in each frame of the page. */
export function growAll(dt: number): void {
  clock += dt;
  waiting.shift()?.();
  if (moving.size === 0) return;
  for (const one of moving)
    try {
      one.step(dt);
    } catch (error) {
      moving.delete(one);
      reportError(error);
    }
}
