import { Sprite, type Container, type Texture } from 'pixi.js';
import type { ClipArt, Frame } from '../art/atlas.ts';
import type { LayerName } from '../art/drawing.ts';
import type { Stance } from './clips.ts';
import type { Standing } from './crowd.ts';
import { addSprite, type Layers } from './layers.ts';

/** The name (`label`) of the sprites that shine by themselves: no light changes their colour. */
export const GLOW = 'glow';

/** So little that nobody else fits between the sprites of a body. */
const OVER = { legs: -0.001, team: 0.001, mark: 0.002, glow: 0.003 } as const;

/**
 * What is drawn of one body. Its clip says which layers it has, and each one is a sprite in its place: under the light
 * what is stuck to the ground, and the rest one on top of the other. The tint of all of them is said again in each frame.
 */
export class Figure {
  readonly body: Sprite;
  /** Of its entity, when it is drawn. */
  private tall = 0;
  private readonly rest: Partial<Record<Exclude<LayerName, 'body'>, Sprite>> = {};
  /** Those that stand among the bodies: none if it has another parent. */
  private readonly standing: Standing[] = [];
  private readonly layers: Layers;
  private readonly parent: Container | null;
  private readonly hold: number;

  /**
   * Another `parent` for what does not stand among the bodies. `hold` is the height a still image is held by, from 0
   * (its top) to 1: a clip brings its own.
   */
  constructor(layers: Layers, empty: Texture, { parent, hold = 1 }: { parent?: Container; hold?: number } = {}) {
    this.layers = layers;
    this.parent = parent ?? null;
    this.hold = hold;
    this.body = this.add(empty, 0);
    this.body.visible = false;
  }

  private add(texture: Texture, over: number): Sprite {
    const s = new Sprite(texture);
    if (this.parent) this.parent.addChild(s);
    else this.standing.push(this.layers.crowd.add(s, over));
    return s;
  }

  /** From the feet to the top, for what goes over it. */
  get height(): number {
    return this.tall || this.body.height;
  }

  /** Whether it brings its own shadow. */
  get grounded(): boolean {
    return this.rest.ground?.visible ?? false;
  }

  private place(s: Sprite, frame: Frame | null, x: number, y: number, flip: number, tint: number): void {
    s.visible = frame !== null;
    if (!frame) return;
    s.texture = frame.texture;
    s.anchor.set(frame.ax, frame.ay);
    s.position.set(x, y);
    s.scale.set(flip, 1);
    s.rotation = 0;
    s.tint = tint;
  }

  /** Most bodies lack some layer, and that must cost nothing. */
  private spriteOf(layer: Exclude<LayerName, 'body'>, wanted: boolean): Sprite | undefined {
    const known = this.rest[layer];
    if (known || !wanted) return known;
    const { texture } = this.body;
    const s = layer === 'ground' ? addSprite(this.layers.shadows, texture) : this.add(texture, OVER[layer]);
    if (layer === 'glow') s.label = GLOW;
    this.rest[layer] = s;
    return s;
  }

  draw({ layers, height }: ClipArt, frame: number, x: number, y: number, stance: Stance): void {
    const { flip, lift, color } = stance;
    const ground = this.spriteOf('ground', layers.ground !== undefined),
      mark = this.spriteOf('mark', layers.mark !== undefined && stance.mark !== null),
      team = this.spriteOf('team', layers.team !== undefined),
      glow = this.spriteOf('glow', layers.glow !== undefined);
    if (ground) this.place(ground, layers.ground?.[frame] ?? null, x, y, flip, 0xffffff);
    this.step(layers.legs?.[frame] ?? null, x, y, stance);
    this.place(this.body, layers.body?.[frame] ?? null, x, y - lift, flip, 0xffffff);
    if (team) this.place(team, layers.team?.[frame] ?? null, x, y - lift, flip, color);
    if (mark) {
      this.place(mark, layers.mark?.[frame] ?? null, x, y - lift, flip, 0xffffff);
      if (stance.mark) mark.texture = stance.mark;
    }
    if (glow) this.place(glow, layers.glow?.[frame] ?? null, x, y - lift, flip, 0xffffff);
    this.tall = height;
  }

  /** Its legs, which can be those of another clip. */
  step(frame: Frame | null, x: number, y: number, { flip, lift }: Stance): void {
    const legs = this.spriteOf('legs', frame !== null);
    if (legs) this.place(legs, frame, x, y - lift, flip, 0xffffff);
  }

  /** A single image. */
  still(texture: Texture, x: number, y: number, { flip, lift }: Stance, tint: number): void {
    // Not `hide`: Pixi does a lot of work again when something is seen or stops being seen, even within a frame.
    this.hideRest();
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
    this.hideRest();
  }

  private hideRest(): void {
    const { ground, legs, team, mark, glow } = this.rest;
    if (ground) ground.visible = false;
    if (legs) legs.visible = false;
    if (mark) mark.visible = false;
    if (team) team.visible = false;
    if (glow) glow.visible = false;
  }

  /** How far down it stands: it covers whoever is higher. */
  set depth(y: number) {
    for (const one of this.standing) one.depth = y + one.over;
  }

  set alpha(alpha: number) {
    this.body.alpha = alpha;
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]!.alpha = alpha;
  }

  destroy(): void {
    for (const one of this.standing) this.layers.crowd.remove(one);
    this.body.destroy();
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]!.destroy();
  }
}
