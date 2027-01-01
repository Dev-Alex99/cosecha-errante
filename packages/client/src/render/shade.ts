import type { Sky } from '../entities/sky.ts';
import type { Standing } from './crowd.ts';
import { lerp } from './moment.ts';

/** A light that is on, as it is drawn in this frame. */
export interface Lit {
  /** In whole units: moved by fractions, the edge of its bands would boil. */
  x: number;
  y: number;
  radius: number;
  color: number;
  /** From 0 to 1. */
  strength: number;
}

/** What is seen from above, like the shadows and the rings, is wider than tall. */
export const SQUASH = 1.18;
/** The part of the way at which the sky has the colour of dusk, and the one at which the lights begin to be seen. */
const DUSK_AT = 0.45;
const LIGHTS_FROM = 0.15;

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
const smooth = (n: number): number => n * n * (3 - 2 * n);
const red = (color: number): number => (color >> 16) & 255;
const green = (color: number): number => (color >> 8) & 255;
const blue = (color: number): number => color & 255;
const WHITE = 0xffffff;

/** A color between two, channel by channel. */
export const blend = (a: number, b: number, k: number): number =>
  (Math.round(lerp(red(a), red(b), k)) << 16) |
  (Math.round(lerp(green(a), green(b), k)) << 8) |
  Math.round(lerp(blue(a), blue(b), k));

type Body = Pick<Standing, 'depth'> & { readonly sprite: { readonly x: number; readonly tint: number } };

/** How dark it is and what lights it up, without drawing it. It creates nothing once it has seen the most lights. */
export class Shade {
  /** 0 by day and 1 at night. It moves in a straight line, so that dusk lasts what the sky says. */
  dark = 0;
  /** The first `count` are on. The rest wait to be used again. */
  readonly lights: Lit[] = [];
  count = 0;
  /** What is left of the colour of a body where no light reaches. */
  least = WHITE;
  private sky: Sky;

  constructor(sky: Sky) {
    this.sky = sky;
  }

  /** `night`: how dark it is going to be, from 0 to 1. Another sky comes in by day, or in the middle of a night that is as dark as its own. One that changes by itself, always. */
  begin(dt: number, night: number, sky = this.sky): void {
    if (this.dark === 0 || sky.night === this.sky.night) this.sky = sky;
    const step = dt / this.sky.seconds;
    this.dark = this.dark < night ? Math.min(night, this.dark + step) : Math.max(night, this.dark - step);
    this.count = 0;
    this.least = blend(WHITE, this.sky.body, smooth(this.dark));
  }

  add(x: number, y: number, radius: number, color: number, strength: number): void {
    const now = strength * smooth(clamp((this.dark - LIGHTS_FROM) / (1 - LIGHTS_FROM)));
    if (now < 0.01) return;
    const lit = (this.lights[this.count] ??= { x: 0, y: 0, radius: 0, color: 0, strength: 0 });
    this.count++;
    lit.x = Math.round(x);
    lit.y = Math.round(y);
    lit.radius = radius;
    lit.color = color;
    lit.strength = now;
  }

  /** What is left of the colour of the floor where no light reaches. */
  get floor(): number {
    const { dark, sky } = this;
    return dark < DUSK_AT
      ? blend(WHITE, sky.dusk, smooth(dark / DUSK_AT))
      : blend(sky.dusk, sky.night, smooth((dark - DUSK_AT) / (1 - DUSK_AT)));
  }

  /**
   * The colour of a body where it stands. Of all the lights that reach it, the strongest one counts, as on the floor. It is
   * given whole: in each frame, two numbers with decimals for each body were the most garbage of all the lights.
   */
  tint({ sprite, depth: y }: Body): number {
    const { x, tint: own } = sprite;
    if (this.dark === 0) return own;
    let r = 0,
      g = 0,
      b = 0;
    for (let i = 0; i < this.count; i++) {
      const lit = this.lights[i];
      const dx = x - lit.x,
        dy = (y - lit.y) * SQUASH,
        far = dx * dx + dy * dy;
      if (far >= lit.radius * lit.radius) continue;
      const near = (1 - Math.sqrt(far) / lit.radius) * lit.strength;
      r = Math.max(r, near * red(lit.color));
      g = Math.max(g, near * green(lit.color));
      b = Math.max(b, near * blue(lit.color));
    }
    const { least } = this;
    return (
      (Math.round((red(own) * lerp(red(least), 255, r / 255)) / 255) << 16) |
      (Math.round((green(own) * lerp(green(least), 255, g / 255)) / 255) << 8) |
      Math.round((blue(own) * lerp(blue(least), 255, b / 255)) / 255)
    );
  }
}
