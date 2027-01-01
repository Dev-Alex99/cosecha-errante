import type { Container, Renderer, Sprite } from 'pixi.js';
import type { Assets } from '../art/atlas.ts';
import { MEADOW, type Sky } from '../entities/sky.ts';
import { Darkness } from './darkness.ts';
import { GLOW } from './figure.ts';
import type { Crowd } from './crowd.ts';
import { addSprite, type Layers } from './layers.ts';
import { Shade } from './shade.ts';

export interface Light {
  /** How far it reaches on the floor. */
  radius: number;
  color: number;
  /** How much of the night it takes away, from 0 to 1: with 1, at its centre the floor looks as by day. */
  night: number;
  /** How bright its halo on the floor is, by day too. For what must be noticed at any time. */
  halo: number;
  /** Pixels over the feet of whoever carries it. */
  up: number;
}

/** A light that goes out by itself. */
export interface Flash extends Light {
  seconds: number;
}

interface Burning {
  flash: Flash;
  x: number;
  y: number;
  left: number;
  /** See `Fx.guess`. */
  guess: number;
}
const MAX_FLASHES = 12;
const HALO = 0.75;

/** What lights up the floor and the bodies. Lights are added again in each frame, between `begin` and `end`. */
export class Lights {
  private readonly shade = new Shade(MEADOW);
  private readonly darkness: Darkness;
  private readonly halos: Sprite[] = [];
  private shown = 0;
  private readonly flashes: Burning[] = [];
  private readonly assets: Assets;
  private readonly layers: Layers;

  constructor(assets: Assets, layers: Layers, renderer: Renderer) {
    this.assets = assets;
    this.layers = layers;
    layers.halos.blendMode = 'add';
    this.darkness = new Darkness(renderer, layers.dark);
  }

  /** What gives light without being a round one: see `Darkness`. */
  shine(what: Container): void {
    this.darkness.shine(what);
  }

  /** 0 by day and 1 at night. */
  get dark(): number {
    return this.shade.dark;
  }

  /** What is left of the colour of a body where no light reaches. */
  get body(): number {
    return this.shade.least;
  }

  /** `night`: how dark it is going to be, from 0 to 1. `sky`: the one of that place and that night. */
  /** That dark at once, without the time that it takes the sun. */
  turnTo(dark: number): void {
    this.shade.dark = dark;
  }

  begin(dt: number, night: number, sky?: Sky): void {
    this.shade.begin(dt, night, sky);
    this.shown = 0;
    for (const f of this.flashes) {
      if (f.left <= 0) continue;
      f.left -= dt;
      if (f.left > 0) this.add(f.x, f.y, f.flash, 1, f.left / f.flash.seconds);
    }
  }

  add(x: number, y: number, light: Light, size = 1, part = 1): void {
    const radius = light.radius * size;
    this.shade.add(x, y - light.up, radius, light.color, light.night * part);
    if (light.halo === 0) return;
    const s = (this.halos[this.shown] ??= addSprite(this.layers.halos, this.assets.sprite('glow')));
    this.shown++;
    s.visible = true;
    s.position.set(x, y - light.up);
    s.scale.set((radius * HALO) / 64);
    s.tint = light.color;
    s.alpha = light.halo * part;
  }

  flash(x: number, y: number, flash: Flash, guess = 0): void {
    let free = this.flashes.find((f) => f.left <= 0);
    if (!free) {
      if (this.flashes.length === MAX_FLASHES) return;
      free = { flash, x, y, left: 0, guess };
      this.flashes.push(free);
    }
    Object.assign(free, { flash, x, y, left: flash.seconds, guess });
  }

  /** It never happened. */
  undo(guess?: number): void {
    for (const f of this.flashes) if ((guess ?? f.guess) === f.guess) f.left = 0;
  }

  /** When every light is in: the floor and the bodies take them. The rectangle is the part of the world on the screen. */
  end(left: number, top: number, width: number, height: number): void {
    for (let i = this.shown; i < this.halos.length; i++) this.halos[i].visible = false;
    shadeBodies(this.shade, this.layers);
    this.darkness.draw(this.shade, left, top, width, height);
  }
}

/** Each one says its own colour again in every frame, and how far down it stands. What shines by itself keeps its own. */
export function shadeBodies(shade: Shade, { crowd, low }: Pick<Layers, 'crowd' | 'low'>): void {
  if (shade.dark === 0) return;
  shadeAll(shade, crowd);
  shadeAll(shade, low);
}
function shadeAll(shade: Shade, { all }: Crowd): void {
  for (let i = 0; i < all.length; i++) {
    const { sprite, depth } = all[i];
    if (sprite.visible && sprite.label !== GLOW) sprite.tint = shade.tint(sprite.x, depth, sprite.tint);
  }
}
