import { Rectangle, Sprite, Texture, type Container } from 'pixi.js';
import type { Assets, ClipArt, ClipName, Frame } from '../art/atlas.ts';
import { frameAt } from '../art/timeline.ts';
import { crisp } from '../render/layers.ts';

/** What puts the drawings of the scene in their places. */
export class Kit {
  readonly assets: Assets;
  /** Parts of drawings that only the scene cuts. */
  private readonly cuts: Texture[] = [];

  constructor(assets: Assets) {
    this.assets = assets;
  }

  sprite(parent: Container, texture = this.assets.sprite('px')): Sprite {
    const s = crisp(new Sprite(texture));
    parent.addChild(s);
    return s;
  }
  many(count: number, parent: Container): Sprite[] {
    return Array.from({ length: count }, () => this.sprite(parent));
  }

  /** The part of a drawing that starts in that point of it. */
  cut({ source, frame }: Texture, x: number, y: number, width: number, height: number): Texture {
    const made = new Texture({ source, frame: new Rectangle(frame.x + x, frame.y + y, width, height) });
    this.cuts.push(made);
    return made;
  }
  destroy(): void {
    for (const made of this.cuts) made.destroy();
  }

  frame(name: ClipName, ticks = 0): Frame | null {
    const art = this.assets.clip(name);
    return this.at(art, ticks);
  }
  at({ timeline, layers }: ClipArt, ticks: number): Frame | null {
    return layers.body?.[frameAt(timeline, ticks)] ?? null;
  }

  wear(s: Sprite, frame: Frame | null): void {
    s.visible = frame !== null;
    if (!frame) return;
    if (s.texture !== frame.texture) s.texture = frame.texture;
    s.anchor.set(frame.ax, frame.ay);
  }

  /** Those of a row that repeats, from the left of the screen. */
  row(all: Sprite[], frame: Frame | null, wide: number, y: number, moved: number, left: number, right: number): void {
    const start = Math.floor((left + moved) / wide) * wide - moved;
    for (let i = 0; i < all.length; i++) {
      const s = all[i],
        x = start + i * wide;
      this.wear(s, x < right ? frame : null);
      // One unit over the next one: between two of them there is never a line.
      s.position.set(Math.round(x), y);
    }
  }
}
