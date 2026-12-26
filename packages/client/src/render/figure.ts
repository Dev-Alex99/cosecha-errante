import type { Container, Sprite, Texture } from 'pixi.js';
import type { ClipArt, Frame } from '../art/atlas.ts';
import type { LayerName } from '../art/drawing.ts';
import type { Stance } from './clips.ts';
import { addSprite, type Layers } from './layers.ts';

/** The name (`label`) of the sprites that shine by themselves: no light changes their colour. */
export const GLOW = 'glow';

/** So little that nobody else fits between the sprites of a body. */
const OVER = { team: 0.001, glow: 0.002 } as const;

/**
 * What is drawn of one body. Its clip says which layers it has, and each one is a sprite in its place: under the light
 * what is stuck to the ground, and the rest one on top of the other. The tint of all of them is said again in each frame.
 */
export class Figure {
  readonly body: Sprite;
  /** Of its entity, when it is drawn. */
  private tall = 0;
  private readonly rest: Partial<Record<Exclude<LayerName, 'body'>, Sprite>> = {};
  private readonly layers: Layers;
  private readonly parent: Container;
  private readonly hold: number;

  /**
   * Another `parent` for what does not stand among the bodies. `hold` is the height a still image is held by, from 0
   * (its top) to 1: a clip brings its own.
   */
  constructor(layers: Layers, empty: Texture, { parent = layers.bodies, hold = 1 } = {}) {
    this.layers = layers;
    this.parent = parent;
    this.hold = hold;
    this.body = addSprite(parent, empty);
    this.body.visible = false;
  }

  /** From the feet to the top, for what goes over it. */
  get height(): number {
    return this.tall || this.body.height;
  }

  /** Whether it brings its own shadow. */
  get grounded(): boolean {
    return this.rest.ground?.visible ?? false;
  }

  private put(layer: LayerName, frame: Frame | null | undefined, x: number, y: number, flip: number, tint: number) {
    let s = layer === 'body' ? this.body : this.rest[layer];
    if (!frame) {
      if (s) s.visible = false;
      return;
    }
    if (!s) {
      s = addSprite(layer === 'ground' ? this.layers.shadows : this.parent, frame.texture);
      if (layer === 'glow') s.label = GLOW;
      this.rest[layer as Exclude<LayerName, 'body'>] = s;
    }
    s.visible = true;
    s.texture = frame.texture;
    s.anchor.set(frame.ax, frame.ay);
    s.position.set(x, y);
    s.scale.set(flip, 1);
    s.rotation = 0;
    s.tint = tint;
  }

  draw({ layers, height }: ClipArt, frame: number, x: number, y: number, { flip, lift, color }: Stance): void {
    this.put('ground', layers.ground?.[frame], x, y, flip, 0xffffff);
    this.put('body', layers.body?.[frame], x, y - lift, flip, 0xffffff);
    this.put('team', layers.team?.[frame], x, y - lift, flip, color);
    this.put('glow', layers.glow?.[frame], x, y - lift, flip, 0xffffff);
    this.tall = height;
  }

  /** A single image. */
  still(texture: Texture, x: number, y: number, { flip, lift }: Stance, tint: number): void {
    this.hide();
    const { body } = this;
    body.visible = true;
    body.texture = texture;
    body.anchor.set(0.5, this.hold);
    body.position.set(x, y - lift);
    body.scale.set(flip, 1);
    body.rotation = 0;
    body.tint = tint;
    this.tall = 0;
  }

  hide(): void {
    this.body.visible = false;
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]!.visible = false;
  }

  /** How far down it stands: it covers whoever is higher. */
  set depth(y: number) {
    this.body.zIndex = y;
    if (this.rest.team) this.rest.team.zIndex = y + OVER.team;
    if (this.rest.glow) this.rest.glow.zIndex = y + OVER.glow;
  }

  set alpha(alpha: number) {
    this.body.alpha = alpha;
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]!.alpha = alpha;
  }

  destroy(): void {
    this.body.destroy();
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]!.destroy();
  }
}
