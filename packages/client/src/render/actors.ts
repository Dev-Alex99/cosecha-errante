import type { Sprite } from 'pixi.js';
import { Figure } from './figure.ts';
import { addSprite, type Scene } from './layers.ts';

/** What someone who walks around needs to be drawn. */
export interface Actor {
  id: number;
  figure: Figure;
  /** What goes over any clip of the figure, once it has been needed. */
  over: Figure | null;
  shadow: Sprite;
  bar: Sprite;
  ring: Sprite;
  seen: number;
  /** As it was drawn last. */
  kind: number;
  x: number;
  y: number;
  lift: number;
  flip: 1 | -1;
  moving: boolean;
  hurt: boolean;
  /** When it was last hurt, in seconds. */
  hurtAt: number;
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
        figure: new Figure(layers, assets.sprite('px')),
        over: null,
        shadow: addSprite(layers.shadows, assets.sprite('shadow')),
        bar: addSprite(layers.fx, assets.sprite('px'), 0, 0.5),
        ring: addSprite(layers.marks, assets.sprite('ring')),
        seen: 0,
        kind: -1,
        x: 0,
        y: 0,
        lift: 0,
        flip: 1,
        moving: false,
        hurt: false,
        hurtAt: -Infinity,
      };
      a.shadow.alpha = 0.35;
      a.ring.visible = false;
      this.all.set(id, a);
    }
    a.seen = frame;
    return a;
  }

  /** The nearest one of that kind, among those drawn in the last frame. */
  nearest(kind: number, x: number, y: number): Actor | undefined {
    let found: Actor | undefined,
      least = Infinity;
    for (const a of this.all.values()) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (a.kind !== kind || d >= least) continue;
      found = a;
      least = d;
    }
    return found;
  }

  /** Takes away those who were not drawn in this frame. */
  sweep(): void {
    for (const a of this.all.values()) {
      if (a.seen === this.scene.frame) continue;
      a.figure.destroy();
      a.over?.destroy();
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
