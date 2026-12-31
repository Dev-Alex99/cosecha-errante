import { Container, Sprite, type Texture } from 'pixi.js';
import type { Assets, Frame } from '../art/atlas.ts';
import { Crowd } from './crowd.ts';
import type { Fx } from './fx.ts';
import type { Lights } from './lights.ts';

/**
 * The order in which things cover each other, from the bottom up.
 *
 * Everything in the scene has one of four shapes, that is, the same fields in the same order: `Container`, `Sprite`,
 * `TilingSprite` (the land) and `Mesh` (the night). Pixi moves them all with the same function, and once V8 has seen
 * five there, each sprite that moves leaves garbage in every frame: 2 MB/s with 48 enemies. A fifth class does it, and
 * so does a `zIndex`, a mask or a field of our own in only some of them.
 */
export class Layers {
  readonly world = new Container();
  readonly land = new Container();
  readonly soil = new Container();
  readonly shadows = new Container();
  /** What passes over the floor: shadows of clouds, snow that the wind drags. */
  readonly veil = new Container();
  /** The night, over everything that is stuck to the floor and under the rest. */
  readonly dark = new Container();
  readonly halos = new Container();
  /** Clouds that lie on the ground. Under all that warns or hurts there, whoever came first. */
  readonly mist = new Container();
  /** What shines by itself on the land: the night does not touch it, and bodies cover it. */
  readonly emit = new Container();
  /** What comes out of the ground and is no higher than a foot: under the rings, so that no blow lands without its warning. */
  readonly roots = new Container();
  readonly low = new Crowd(this.roots);
  /** What a plant does to the ground before it wakes up. Under the rings, whenever its code arrives. */
  readonly cracks = new Container();
  /** Rings: where a blow will land, who is who and which plot is at hand. */
  readonly marks = new Container();
  /** Whoever is in `crowd`, in its order. Their tint is set again in each frame, and `Lights` shades it. */
  readonly bodies = new Container();
  readonly crowd = new Crowd(this.bodies);
  readonly shots = new Container();
  readonly fx = new Container();
  /** What must be known wherever one is: the dials of the plants that are about to wake up. */
  readonly signs = new Container();
  /** What falls or flies between the shell and whoever looks. */
  readonly air = new Container();

  constructor() {
    this.world.addChild(this.land, this.soil, this.shadows, this.veil, this.dark);
    this.world.addChild(this.halos, this.mist, this.emit, this.roots, this.cracks);
    this.world.addChild(this.marks, this.bodies);
    this.world.addChild(this.shots, this.fx, this.air, this.signs);
  }
}

/** What everyone who draws a part of the game needs. */
export interface Scene {
  assets: Assets;
  layers: Layers;
  lights: Lights;
  fx: Fx;
  /** Whoever looks has asked for less movement: nothing shakes, blinks or crosses the floor. */
  calm: boolean;
  /** Seconds and frames since the page opened. */
  time: number;
  frame: number;
}

/**
 * For whatever comes from a packed drawing: its corners go to whole pixels of the screen. When one fell exactly in the
 * middle of a pixel, the graphics card decided by the last decimal of its place in the atlas, and packing one more
 * drawing changed what was seen of the others.
 */
export function crisp(s: Sprite): Sprite {
  s.roundPixels = true;
  return s;
}

export function addSprite(parent: Container, texture: Texture, ax = 0.5, ay = 0.5): Sprite {
  const s = new Sprite(texture);
  s.anchor.set(ax, ay);
  parent.addChild(s);
  return s;
}

/** That frame of a clip, or nothing. A sprite that is not seen costs nothing. */
export function show(s: Sprite, frame: Frame | null | undefined): void {
  if (!frame) {
    if (s.visible) s.visible = false;
    return;
  }
  if (!s.visible) s.visible = true;
  if (s.texture !== frame.texture) {
    s.texture = frame.texture;
    s.anchor.set(frame.ax, frame.ay);
  }
}
