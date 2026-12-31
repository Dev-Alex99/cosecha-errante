import type { Container, Sprite } from 'pixi.js';

/** A sprite that stands on the floor. */
export interface Standing {
  readonly sprite: Sprite;
  /** What it adds to the depth of its body, so that it covers the rest of it. */
  readonly over: number;
  /** How far down it stands: it covers whoever is higher. */
  depth: number;
}

/**
 * The bodies, ordered by how far down they stand. Not with the `zIndex` of Pixi: it adds fields to whoever has one, which
 * is expensive for the whole scene (see `Layers`), and builds the scene again in every frame in which somebody moves, even
 * if nobody overtakes anybody.
 */
export class Crowd {
  /** In the same order as the children of the layer. */
  readonly all: Standing[] = [];
  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  add(sprite: Sprite, over: number): Standing {
    const one = { sprite, over, depth: 0 };
    this.layer.addChild(sprite);
    this.all.push(one);
    return one;
  }

  remove(one: Standing): void {
    this.all.splice(this.all.indexOf(one), 1);
    this.layer.removeChild(one.sprite);
  }

  /**
   * Once in each frame, when everybody has said where they stand. Between two frames few overtake others, so only those
   * are moved. Two at the same depth stay as they were.
   */
  sort(): void {
    const { all, layer } = this,
      { children } = layer;
    let moved = false;
    for (let i = 1; i < all.length; i++) {
      const one = all[i];
      let to = i;
      while (to > 0 && all[to - 1].depth > one.depth) {
        all[to] = all[to - 1];
        children[to] = children[to - 1];
        to--;
      }
      if (to === i) continue;
      all[to] = one;
      children[to] = one.sprite;
      moved = true;
    }
    // What `setChildIndex` does, once for everybody: it makes two lists for each one that it moves.
    if (moved && layer.parentRenderGroup) layer.parentRenderGroup.structureDidChange = true;
  }
}
