import type { Sprite } from 'pixi.js';
import { addSprite, type Scene } from './layers.ts';

/** What someone who walks around needs to be drawn. */
export interface Actor {
  id: number;
  body: Sprite;
  shadow: Sprite;
  bar: Sprite;
  ring: Sprite;
  seen: number;
  lastX: number;
  flip: 1 | -1;
}

const BAR = 16;

/** Each one keeps its own sprites for as long as it is there. */
export class Actors {
  private readonly all = new Map<number, Actor>();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  get(id: number): Actor {
    const { assets, layers, frame } = this.scene;
    let a = this.all.get(id);
    if (!a) {
      a = {
        id,
        // Its clip changes the picture.
        body: addSprite(layers.bodies, assets.sprite('px'), 0.5, 1),
        shadow: addSprite(layers.shadows, assets.sprite('shadow')),
        bar: addSprite(layers.fx, assets.sprite('px'), 0, 0.5),
        ring: addSprite(layers.marks, assets.sprite('ring')),
        seen: 0,
        lastX: 0,
        flip: 1,
      };
      a.shadow.alpha = 0.35;
      a.ring.visible = false;
      this.all.set(id, a);
    }
    a.seen = frame;
    return a;
  }

  /** Takes away those who were not drawn in this frame. */
  sweep(): void {
    for (const a of this.all.values()) {
      if (a.seen === this.scene.frame) continue;
      a.body.destroy();
      a.shadow.destroy();
      a.bar.destroy();
      a.ring.destroy();
      this.all.delete(a.id);
    }
  }
}

/** Its health, from 0 to 1. */
export function showBar({ bar }: Actor, x: number, y: number, health: number, tint: number, visible: boolean): void {
  bar.visible = visible;
  bar.position.set(x - BAR / 2, y);
  bar.scale.set((BAR * health) / 4, 0.5);
  bar.tint = tint;
}
