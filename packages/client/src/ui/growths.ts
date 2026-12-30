import { clamp, sheet, smooth, type Img } from './common.ts';

type G = CanvasRenderingContext2D;

/** Something that grows over the game, stays, and goes back to where it came from. */
export interface Growth {
  /** It is painted again only when this changes, or while it moves. */
  key: string;
  seconds: number;
  /** Before it starts. */
  wait: number;
  /** `t` from 0 to 1. */
  paint(g: G, t: number): void;
  /** What never stays still: its sap. Over everything. */
  live?(g: G, time: number, t: number): void;
}
interface Planted extends Growth {
  t: number;
  to: 0 | 1;
  left: number;
  shown: string;
}

/** All that grows on the screen, on one canvas with pixels as large as those of the world. What is still is kept. */
export class Garden {
  readonly el: Img;
  private g: G;
  private readonly still: Img;
  private s: G;
  private readonly all = new Map<string, Planted>();
  private stale = true;
  private w = 0;
  private h = 0;
  time = 0;
  /** Milliseconds of the last frames: for the costs of the prototype. */
  spent = 0;

  constructor(id: string) {
    [this.el, this.g] = sheet(1, 1);
    [this.still, this.s] = sheet(1, 1);
    this.el.id = id;
    this.fit();
  }
  /** True if the window has another size. */
  fit(): boolean {
    const w = Math.ceil(innerWidth / 2),
      h = Math.ceil(innerHeight / 2);
    if (w === this.w && h === this.h) return false;
    this.w = w;
    this.h = h;
    for (const c of [this.el, this.still]) Object.assign(c, { width: w, height: h });
    this.stale = true;
    return true;
  }
  get width(): number {
    return this.w;
  }
  get height(): number {
    return this.h;
  }
  has(name: string): boolean {
    return this.all.get(name)?.to === 1;
  }
  /** Plants it, or changes it for that one if it was already there: then it does not grow again. */
  plant(name: string, growth: Growth, again = false): void {
    const known = this.all.get(name);
    if (known && known.to === 1 && !again) {
      if (known.key === growth.key) return;
      Object.assign(known, growth);
      known.left = Math.min(known.left, growth.wait);
      this.stale = true;
      return;
    }
    this.all.set(name, { ...growth, t: known && !again ? known.t : 0, to: 1, left: growth.wait, shown: '' });
    this.stale = true;
  }
  /** It goes back into itself, in those seconds. */
  pull(name: string, seconds = 0.5): void {
    const known = this.all.get(name);
    if (!known || known.to === 0) return;
    known.to = 0;
    known.left = 0;
    known.seconds = seconds;
    this.stale = true;
  }
  pullAll(seconds = 0.5, but: (name: string) => boolean = () => false): void {
    for (const name of this.all.keys()) if (!but(name)) this.pull(name, seconds);
  }
  step(dt: number, quick: boolean): void {
    const start = performance.now();
    this.time += dt;
    for (const [name, one] of this.all) {
      if (one.t === one.to) continue;
      if (one.left > 0 && !quick) {
        one.left -= dt;
        continue;
      }
      const by = quick ? 1 : dt / one.seconds;
      one.t = clamp(one.t + (one.to ? by : -by));
      if (one.t === one.to) this.stale = true;
      if (one.t === 0) this.all.delete(name);
    }
    if (this.stale) {
      this.stale = false;
      this.s.clearRect(0, 0, this.w, this.h);
      for (const one of this.all.values()) if (one.t === 1 && one.to === 1) one.paint(this.s, 1);
    }
    const { g } = this;
    g.clearRect(0, 0, this.w, this.h);
    g.drawImage(this.still, 0, 0);
    for (const one of this.all.values()) if (one.t > 0 && !(one.t === 1 && one.to === 1)) one.paint(g, smooth(one.t));
    for (const one of this.all.values()) if (one.t > 0 && !quick) one.live?.(g, this.time, smooth(one.t));
    this.spent += (performance.now() - start - this.spent) * 0.05;
  }
}
