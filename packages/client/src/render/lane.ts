import type { Sprite } from 'pixi.js';
import type { Assets } from '../art/atlas.ts';
import { addSprite, type Layers } from './layers.ts';
import { lerp } from './moment.ts';

/** The colours of the rings of `showWarning`, which are what everybody already knows. */
const EDGE = 0xffedd0,
  LINE = 0xff3030;
/** What a `px` measures. */
const PX = 4;
/** Pixels from one arrowhead to the next, how long each arm is, and how many of those gaps they go in a second. */
const HEADS = { every: 30, arm: 15, thick: 3, speed: 2.2 } as const;
const ARMS = 0.75;
/** What is seen of the floor that it has not filled yet, and of the one that it has. */
const FILL = { rest: 0.12, full: 0.34 } as const;
/** Seconds that it takes to go once she has set off. */
const GOES = 0.35;

/**
 * The way that somebody is about to run over. It fills up from them to its end, and it is full when they set off: whoever
 * is inside knows how long they have, and that they get out through its sides.
 */
export class Lane {
  private readonly all: Sprite[] = [];
  private used = 0;
  private readonly assets: Assets;
  private readonly layers: Layers;
  private readonly from = { x: 0, y: 0 };
  private readonly to = { x: 0, y: 0 };
  private wide = 0;
  /** From 0 to 1, how much of it is seen. */
  private seen = 0;
  private filled = 0;
  private told = false;

  constructor(assets: Assets, layers: Layers) {
    this.assets = assets;
    this.layers = layers;
  }

  /** In each frame in which it is there. `part`: of the time until they set off. */
  tell(x: number, y: number, to: Readonly<{ x: number; y: number }>, wide: number, part: number): void {
    this.from.x = x;
    this.from.y = y;
    this.to.x = to.x;
    this.to.y = to.y;
    this.wide = wide;
    this.filled = part;
    this.seen = 1;
    this.told = true;
  }

  /** Once in every frame, after whoever tells it. */
  draw(dt: number, time: number, calm: boolean): void {
    if (!this.told) this.seen = Math.max(0, this.seen - dt / GOES);
    this.told = false;
    this.used = 0;
    if (this.seen > 0) this.drawAll(calm ? 0 : time);
    for (let i = this.used; i < this.all.length; i++) this.all[i].visible = false;
  }

  private drawAll(time: number): void {
    const { from, to, wide, filled } = this;
    const dx = to.x - from.x,
      dy = to.y - from.y,
      long = Math.sqrt(dx * dx + dy * dy) || 1,
      angle = Math.atan2(dy, dx),
      ux = dx / long,
      uy = dy / long;
    this.bar(from.x + dx / 2, from.y + dy / 2, long, wide * 2, angle, LINE, FILL.rest);
    const done = long * filled;
    if (done > 1) this.bar(from.x + (ux * done) / 2, from.y + (uy * done) / 2, done, wide * 2, angle, LINE, FILL.full);
    // How far it has got, which is what counts the time down.
    this.bar(from.x + ux * done, from.y + uy * done, 3, wide * 2, angle, EDGE, 0.9);
    for (let side = -1; side <= 1; side += 2) {
      const mx = from.x + dx / 2 - uy * side * wide,
        my = from.y + dy / 2 + ux * side * wide;
      this.bar(mx, my, long, 5, angle, EDGE, 0.85);
      this.bar(mx, my, long, 2, angle, LINE, 1);
    }
    const starts = ((time * HEADS.speed) % 1) * HEADS.every;
    for (let at = starts + HEADS.arm; at < long; at += HEADS.every) {
      const near = Math.min(1, (long - at) / 24, at / 24);
      const alpha = lerp(0.35, 0.9, at < done ? 1 : 0) * Math.max(0, near);
      for (let side = -1; side <= 1; side += 2) {
        // Each arm goes back from the tip.
        const turn = angle + side * (Math.PI - ARMS),
          reach = HEADS.arm / 2;
        const x = from.x + ux * at + Math.cos(turn) * reach,
          y = from.y + uy * at + Math.sin(turn) * reach;
        this.bar(x, y, HEADS.arm, HEADS.thick, turn, EDGE, alpha);
      }
    }
  }

  private bar(x: number, y: number, long: number, thick: number, angle: number, tint: number, alpha: number): void {
    const s = (this.all[this.used] ??= addSprite(this.layers.marks, this.assets.sprite('px')));
    this.used++;
    s.visible = true;
    s.position.set(x, y);
    s.rotation = angle;
    s.scale.set(long / PX, thick / PX);
    s.tint = tint;
    s.alpha = alpha * this.seen;
  }
}
