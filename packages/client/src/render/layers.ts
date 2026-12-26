import { Container, Sprite, type Texture } from 'pixi.js';
import type { Assets } from '../art/atlas.ts';
import type { Fx } from './fx.ts';
import type { Lights } from './lights.ts';

/** The order in which things cover each other, from the bottom up. */
export class Layers {
  readonly world = new Container();
  readonly land = new Container();
  readonly soil = new Container();
  readonly shadows = new Container();
  /** The night, over everything that is stuck to the floor and under the rest. */
  readonly dark = new Container();
  readonly halos = new Container();
  /** Rings: where a blow will land, who is who and which plot is at hand. */
  readonly marks = new Container();
  /** Ordered by zIndex, that is, by how far down they stand. Their tint is set again in each frame, and `Lights` shades it. */
  readonly bodies = new Container({ sortableChildren: true });
  readonly shots = new Container();
  readonly fx = new Container();

  constructor() {
    this.world.addChild(this.land, this.soil, this.shadows, this.dark);
    this.world.addChild(this.halos, this.marks, this.bodies, this.shots, this.fx);
  }
}

/** What everyone who draws a part of the game needs. */
export interface Scene {
  assets: Assets;
  layers: Layers;
  lights: Lights;
  fx: Fx;
  /** Seconds and frames since the page opened. */
  time: number;
  frame: number;
}

export function addSprite(parent: Container, texture: Texture, ax = 0.5, ay = 0.5): Sprite {
  const s = new Sprite(texture);
  s.anchor.set(ax, ay);
  parent.addChild(s);
  return s;
}
