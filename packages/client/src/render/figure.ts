import { Sprite, type Container, type Texture } from 'pixi.js';
import type { ClipArt, Frame } from '../art/atlas.ts';
import type { LayerName } from '../art/drawing.ts';
import { INK } from '../art/palette.ts';
import type { Stance } from './clips.ts';
import type { Standing } from './crowd.ts';
import { addSprite, crisp, type Layers } from './layers.ts';

/** The name (`label`) of the sprites that shine by themselves: no light changes their colour. */
export const GLOW = 'glow';

/** Of the outline, one unit to each side. */
const AROUND = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
] as const;
/** The ink of the drawings, as a tint. */
export const INK_TINT = Number.parseInt(INK.slice(1), 16);

/** So little that nobody else fits between the sprites of a body. */
const OVER = { outline: -0.002, legs: -0.001, team: 0.001, mark: 0.002, glow: 0.003 } as const;

/**
 * What is drawn of one body. Its clip says which layers it has, and each one is a sprite in its place: under the light
 * what is stuck to the ground, and the rest one on top of the other. The tint of all of them is said again in each frame.
 */
export class Figure {
  readonly body: Sprite;
  /** From the feet to the top of its entity, for what goes over it. */
  height = 0;
  private readonly rest: Partial<Record<Exclude<LayerName, 'body'>, Sprite>> = {};
  /** The same as `team`, in ink and behind everything. None until it is needed. */
  private readonly outline: Sprite[] = [];
  /** Those that stand among the bodies: none if it has another parent. */
  private readonly standing: Standing[] = [];
  /** Whether any of it may be on the screen. */
  private shown = false;
  private readonly layers: Pick<Layers, 'shadows' | 'crowd'>;
  private readonly parent: Container | null;

  /** Another `parent` for what does not stand among the bodies. */
  constructor(layers: Pick<Layers, 'shadows' | 'crowd'>, empty: Texture, parent: Container | null = null) {
    this.layers = layers;
    this.parent = parent;
    this.body = this.add(empty, 0);
    this.body.visible = false;
  }

  private add(texture: Texture, over: number): Sprite {
    const s = crisp(new Sprite(texture));
    // Without a crowd to sort them, each one goes to its place from the start.
    if (this.parent)
      this.parent.addChildAt(s, over < 0 ? this.parent.getChildIndex(this.body) : this.parent.children.length);
    else this.standing.push(this.layers.crowd.add(s, over));
    return s;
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
    const s = layer === 'ground' ? crisp(addSprite(this.layers.shadows, texture)) : this.add(texture, OVER[layer]);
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
    if (team) {
      const edge = layers.team?.[frame] ?? null;
      this.place(team, edge, x, y - lift, flip, color);
      if (stance.outline > 0 && this.outline.length === 0)
        for (const _ of AROUND) this.outline.push(this.add(team.texture, OVER.outline));
      for (let i = 0; i < this.outline.length; i++) {
        const { x: dx, y: dy } = AROUND[i];
        this.place(this.outline[i], stance.outline > 0 ? edge : null, x + dx, y - lift + dy, flip, INK_TINT);
        this.outline[i].alpha = stance.outline;
      }
    }
    if (mark) {
      this.place(mark, layers.mark?.[frame] ?? null, x, y - lift, flip, 0xffffff);
      if (stance.mark) mark.texture = stance.mark;
    }
    if (glow) this.place(glow, layers.glow?.[frame] ?? null, x, y - lift, flip, 0xffffff);
    this.height = height;
  }

  /** Its legs, which can be those of another clip. Whatever is drawn of it goes through here. */
  step(frame: Frame | null, x: number, y: number, { flip, lift }: Stance): void {
    this.shown = true;
    const legs = this.spriteOf('legs', frame !== null);
    if (legs) this.place(legs, frame, x, y - lift, flip, 0xffffff);
  }

  /** Where the shape on its hat has just been drawn, from its left and its top. Null for whoever has none. */
  hatInto(at: { x: number; y: number }): boolean {
    const { mark } = this.rest;
    if (!mark?.visible) return false;
    at.x = mark.x + (0.5 - mark.anchor.x) * mark.texture.width * mark.scale.x;
    at.y = mark.y + (0.5 - mark.anchor.y) * mark.texture.height;
    return true;
  }

  /** Over all that is lit of it, until it is drawn again. */
  tint(tint: number): void {
    this.body.tint = tint;
    if (this.rest.legs) this.rest.legs.tint = tint;
  }

  /**
   * On top of how it has been drawn, with its feet where they were: that many pixels aside and taller, and the tint of
   * what shines on it. Until it is drawn again.
   */
  strain(aside: number, taller: number, tint: number): void {
    const { legs, glow } = this.rest;
    this.strained(this.body, aside, taller);
    if (legs) this.strained(legs, aside, taller);
    if (!glow) return;
    this.strained(glow, aside, taller);
    glow.tint = tint;
  }
  private strained(s: Sprite, aside: number, taller: number): void {
    s.x += aside;
    s.scale.y = 1 + taller / Math.max(1, this.height);
  }

  /** Most of those there are wait hidden, and are told again in every frame. */
  hide(): void {
    if (!this.shown) return;
    this.shown = false;
    const { ground, legs, team, mark, glow } = this.rest;
    this.body.visible = false;
    if (ground) ground.visible = false;
    if (legs) legs.visible = false;
    if (mark) mark.visible = false;
    if (team) team.visible = false;
    if (glow) glow.visible = false;
    for (const s of this.outline) s.visible = false;
  }

  /** How far down it stands: it covers whoever is higher. */
  set depth(y: number) {
    const { standing } = this;
    for (let i = 0; i < standing.length; i++) standing[i].depth = y + standing[i].over;
  }

  set alpha(alpha: number) {
    this.body.alpha = alpha;
    if (alpha < 1) for (const s of this.outline) s.alpha *= alpha;
    for (const layer in this.rest) {
      const s = this.rest[layer as keyof typeof this.rest];
      if (s) s.alpha = alpha;
    }
  }

  destroy(): void {
    for (const one of this.standing) this.layers.crowd.remove(one);
    this.body.destroy();
    for (const s of this.outline) s.destroy();
    for (const layer in this.rest) this.rest[layer as keyof typeof this.rest]?.destroy();
  }
}
