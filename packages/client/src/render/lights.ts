import { Sprite, type Container } from 'pixi.js';
import type { Assets } from '../art/atlas.ts';
import { addSprite } from './layers.ts';

export interface Light {
  radius: number;
  color: number;
  /** Strength by day, and how much the dark adds to it. */
  day: number;
  night: number;
  /** Pixels over the feet of whoever carries it. */
  up: number;
}

const DARKEST = 0.56;

/** Everything about the dark and what lights it up. Lights are added again in each frame, between `begin` and `end`. */
export class Lights {
  private dark = 0;
  private lit = 0;
  private readonly night: Sprite;
  private readonly glows: Sprite[] = [];
  private readonly layer: Container;
  private readonly assets: Assets;

  constructor(assets: Assets, layers: { dark: Container; glows: Container }) {
    this.assets = assets;
    this.layer = layers.glows;
    this.layer.blendMode = 'add';
    this.night = addSprite(layers.dark, assets.sprite('px'));
    this.night.tint = 0x17103f;
  }

  /** The rectangle is what the screen shows: its centre and its size. */
  begin(dt: number, night: boolean, x: number, y: number, width: number, height: number): void {
    this.dark += ((night ? DARKEST : 0) - this.dark) * (1 - Math.exp(-dt * 1.6));
    this.night.position.set(x, y);
    // Room for the shaking of the camera.
    this.night.width = width + 40;
    this.night.height = height + 40;
    this.night.alpha = this.dark;
    this.lit = 0;
  }

  add(x: number, y: number, light: Light, size = 1): void {
    const alpha = light.day + this.dark * light.night;
    if (alpha < 0.02) return;
    const s = (this.glows[this.lit] ??= addSprite(this.layer, this.assets.sprite('glow')));
    this.lit++;
    s.visible = true;
    s.position.set(x, y - light.up);
    s.scale.set((light.radius * size) / 64);
    s.tint = light.color;
    s.alpha = alpha;
  }

  end(): void {
    for (let i = this.lit; i < this.glows.length; i++) this.glows[i].visible = false;
  }
}
