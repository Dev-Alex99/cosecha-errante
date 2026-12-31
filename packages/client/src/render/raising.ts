import { Rectangle, Sprite, Texture } from 'pixi.js';
import type { ClipArt, Frame } from '../art/atlas.ts';
import { FALLS, type RaisedCard } from '../entities/raising.ts';
import { PIECE } from '../entities/raised.ts';
import { play } from '../sound/audio.ts';
import { pose, type Clip, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import { crisp, type Scene } from './layers.ts';

/** How many can be in the air at once, and the least time between two of them. */
const FLYING = 16,
  CLOSE = FALLS.seconds / (FLYING - 1);

/** A bit of a drawing, held by the foot of the building, wherever that is: so the light takes all of them for one body. */
interface Part {
  texture: Texture;
  ax: number;
  ay: number;
}
interface Piece {
  /** The middle of its lower edge, from the foot of the building. */
  x: number;
  y: number;
  before: Part | null;
  after: Part | null;
}

/** What there is of a drawing in a rectangle around its foot. */
export function cut({ texture, ax, ay }: Frame, left: number, top: number, width: number, height: number): Part | null {
  const { frame, source } = texture,
    x = Math.round(-ax * frame.width),
    y = Math.round(-ay * frame.height);
  const l = Math.max(left, x),
    t = Math.max(top, y),
    w = Math.min(left + width, x + frame.width) - l,
    h = Math.min(top + height, y + frame.height) - t;
  if (w <= 0 || h <= 0) return null;
  const inside = new Rectangle(frame.x + l - x, frame.y + t - y, w, h);
  return { texture: new Texture({ source, frame: inside }), ax: -l / w, ay: -t / h };
}

/**
 * A building that goes up piece by piece: with each thing that is handed over some fall into place, and with the last one,
 * all that were missing. Whoever comes later finds it as it is.
 */
export class Raising {
  /** The level that is seen. It gets to the one there is when the last of its pieces does. */
  level = 0;
  /** From its foot to the top of what is seen. */
  top = 0;
  /** Those that change go first, from the ground up. */
  private pieces: Piece[] = [];
  private changing = 0;
  /** When each one started to fall. Those before `landed` are in their place, and those from `loose` on have not started. */
  private readonly since = new Float64Array(256);
  private landed = 0;
  private loose = 0;
  private wait = 0;
  /** Between one and the next. */
  private every = 0;
  /** The drawings they were cut from, and what is not cut: the shadow and what shines. */
  private from: Frame | null = null;
  private to: Frame | null = null;
  private rest: ClipArt | null = null;
  private readonly figure: Figure;
  private readonly still: { sprite: Sprite; depth: number }[] = [];
  private readonly flying: { sprite: Sprite; depth: number }[] = [];
  private readonly scene: Scene;
  private readonly stages: readonly Clip[];
  private readonly card: RaisedCard;

  constructor(scene: Scene, stages: readonly Clip[], card: RaisedCard) {
    this.scene = scene;
    this.stages = stages;
    this.card = card;
    this.figure = new Figure(scene.layers, scene.assets.sprite('px'));
  }

  hide(): void {
    this.figure.hide();
    this.hidePieces();
  }

  /** It is finishing a level. */
  get ends(): boolean {
    return this.every !== 0;
  }

  /**
   * `level`, and which part of the next one is done, from 0 to 1. `anew`: nobody has seen how it was before. True in the
   * frame in which a level is finished.
   */
  draw(dt: number, level: number, part: number, x: number, y: number, stance: Stance, anew: boolean): boolean {
    const { assets, time } = this.scene;
    const jumps = anew || level < this.level || level > this.level + 1;
    if (jumps) this.settle(level);
    const now = assets.clip(this.stages[this.level].clip),
      next = this.level + 1 < this.stages.length ? assets.clip(this.stages[this.level + 1].clip) : null;
    const isDone = level > this.level;
    if (next && (isDone || part > 0)) {
      this.cutAll(now, next);
      const goal = isDone ? this.changing : Math.floor(this.changing * part * FALLS.most);
      if (jumps) this.landed = this.loose = goal;
      if (isDone && !this.ends)
        this.every = Math.max(CLOSE, (FALLS.finale - FALLS.seconds) / Math.max(1, goal - this.loose - 1));
      this.wait -= dt;
      while (this.loose < goal && this.wait <= 0 && this.loose - this.landed < FLYING) {
        // Between two frames too: otherwise they would all come late.
        this.since[this.loose++] = time + this.wait;
        this.wait += this.every || FALLS.every;
      }
      if (this.loose === goal) this.wait = Math.max(0, this.wait);
      while (this.landed < this.loose && time - this.since[this.landed] >= FALLS.seconds) {
        const { x: dx, y: dy } = this.pieces[this.landed++];
        this.card.lands(this.scene.fx, x + dx, y + dy, this.ends);
        if (!this.ends) play(this.card.sound, { x: x + dx, y: y + dy });
      }
      if (!isDone || this.landed < this.changing) {
        this.drawPieces(x, y, stance);
        return false;
      }
      this.settle(level);
    }
    this.hidePieces();
    this.top = topOf(assets.clip(this.stages[this.level].clip));
    pose(assets, this.figure, this.stages[this.level], x, y, stance);
    this.figure.depth = y;
    return isDone && !jumps;
  }

  private settle(level: number): void {
    this.level = level;
    this.landed = this.loose = this.wait = this.every = 0;
  }

  /** Again only when one of the two drawings arrives. */
  private cutAll(now: ClipArt, next: ClipArt): void {
    const from = now.layers.body?.[0] ?? null,
      to = next.layers.body?.[0] ?? null;
    if (from === this.from && to === this.to) return;
    this.from = from;
    this.to = to;
    this.rest = { ...now, layers: { ground: now.layers.ground, glow: now.layers.glow } };
    this.top = Math.max(topOf(now), topOf(next));
    const changing: Piece[] = [],
      same: Piece[] = [];
    const { width, height, left, up } = PIECE;
    this.card.maps[this.level].forEach((row, i) => {
      for (let column = 0; column < row.length; column++) {
        const l = column * width - left,
          t = i * height - up;
        const before = from && cut(from, l, t, width, height),
          after = to && cut(to, l, t, width, height);
        const piece = { x: l + width / 2, y: t + height, before, after };
        if (row[column] === '#') changing.push(piece);
        else if (before) same.push(piece);
      }
    });
    changing.sort((a, b) => b.y - a.y);
    this.changing = changing.length;
    this.pieces = [...changing, ...same];
  }

  private drawPieces(x: number, y: number, stance: Stance): void {
    const { time } = this.scene,
      { pieces, figure, rest } = this;
    if (rest) figure.draw(rest, 0, x, y, stance);
    figure.depth = y;
    for (let i = 0; i < pieces.length; i++) {
      const { before, after } = pieces[i];
      put((this.still[i] ??= this.add(0)), i < this.landed ? after : before, x, y, y);
    }
    for (let i = pieces.length; i < this.still.length; i++) this.still[i].sprite.visible = false;
    for (let i = 0; i < FLYING; i++) {
      const at = this.landed + i,
        one = (this.flying[i] ??= this.add(0.01));
      if (at >= this.loose) one.sprite.visible = false;
      else {
        // Faster and faster, as anything that falls.
        const left = 1 - ((time - this.since[at]) / FALLS.seconds) ** 2;
        put(one, pieces[at].after, x, Math.round(y - FALLS.height * Math.max(0, left)), y + 0.01);
      }
    }
  }

  private add(over: number): { sprite: Sprite; depth: number } {
    const { layers, assets } = this.scene;
    return layers.crowd.add(crisp(new Sprite(assets.sprite('px'))), over);
  }

  private hidePieces(): void {
    if (!this.from && !this.to) return;
    this.from = this.to = null;
    for (const { sprite } of this.still) sprite.visible = false;
    for (const { sprite } of this.flying) sprite.visible = false;
    for (const { before, after } of this.pieces) {
      before?.texture.destroy();
      after?.texture.destroy();
    }
    this.pieces = [];
  }
}

const topOf = ({ layers }: ClipArt): number => {
  const frame = layers.body?.[0];
  return frame ? frame.ay * frame.texture.height : 0;
};

function put(one: { sprite: Sprite; depth: number }, part: Part | null, x: number, y: number, depth: number): void {
  const { sprite } = one;
  sprite.visible = part !== null;
  if (!part) return;
  sprite.texture = part.texture;
  sprite.anchor.set(part.ax, part.ay);
  sprite.position.set(x, y);
  sprite.tint = 0xffffff;
  one.depth = depth;
}
