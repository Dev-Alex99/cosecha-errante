import { TICK_RATE } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { frameAt } from '../art/timeline.ts';
import { BLOW, CHEERS, COMES_IN, HURRY, STAYS, type NeighbourCard, type Place } from '../entities/neighbours.ts';
import { play } from '../sound/audio.ts';
import { createStance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** Always the same for each one and each place: the pictures of `pnpm ver` must not depend on who is here. */
const dice = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Somebody of the village who goes about their business. */
class Neighbour {
  private x = 0;
  private y = 0;
  private here = false;
  /** To which place they go. Those before 0 are where they come in. */
  private to = 0;
  private stays = 0;
  private turns = 0;
  private flip: 1 | -1 = 1;
  /** Seconds that they have been hammering. */
  private hammers = 0;
  private readonly stance = createStance();
  private readonly figure: Figure;
  private readonly scene: Scene;
  readonly card: NeighbourCard;
  private readonly id: number;

  constructor(scene: Scene, card: NeighbourCard, id: number) {
    this.scene = scene;
    this.card = card;
    this.id = id;
    this.figure = new Figure(scene.layers, scene.assets.sprite('px'));
  }

  hide(): void {
    this.here = false;
    this.figure.hide();
  }

  /** `levels`: those that are finished. `works`: there is something to hammer. `anew`: they have been here for a while. */
  draw(dt: number, levels: number, ahead: number, works: boolean, cheers: boolean, anew: boolean): void {
    const { card, scene } = this;
    if (levels < card.from) {
      this.hide();
      return;
    }
    if (!this.here) this.comes(anew);
    const job = works ? card.works : undefined;
    let clip: ClipName = card.stand;
    if (cheers) clip = card.cheer;
    else if (this.stays > 0 && (!job || job.at === this.at)) {
      if (job) {
        clip = job.clip;
        this.flip = job.flip;
        this.hammer(dt);
      } else this.stays -= dt;
    } else if (this.walk(dt * card.pace * (job ? HURRY : 1))) clip = card.walk;
    const art = scene.assets.clip(clip);
    this.stance.flip = this.flip;
    const ticks = job && clip === job.clip ? this.hammers * TICK_RATE : (scene.time + this.id * 0.37) * TICK_RATE;
    this.figure.draw(art, frameAt(art.timeline, ticks), Math.round(this.x + ahead), Math.round(this.y), this.stance);
    this.figure.depth = this.y;
  }

  /** The place where they are, or the last one they left. */
  private get at(): number {
    return (this.to + this.card.round.length - 1) % this.card.round.length;
  }

  private placeOf(i: number): Place {
    return i < 0 ? COMES_IN[COMES_IN.length + i] : this.card.round[i];
  }

  private comes(anew: boolean): void {
    this.here = true;
    this.hammers = 0;
    const { round } = this.card;
    const start = anew ? Math.floor(dice(this.id, 1) * round.length) : -COMES_IN.length;
    const { x, y } = this.placeOf(start);
    this.x = x;
    this.y = y;
    this.to = anew ? (start + 1) % round.length : start + 1;
    this.stays = anew ? dice(this.id, 2) * STAYS.most : 0;
  }

  /** False once they get there. */
  private walk(step: number): boolean {
    this.stays = 0;
    const { x, y } = this.placeOf(this.to);
    const dx = x - this.x,
      dy = y - this.y,
      far = Math.hypot(dx, dy);
    if (Math.abs(dx) > 1) this.flip = dx > 0 ? 1 : -1;
    if (far > step) {
      this.x += (dx / far) * step;
      this.y += (dy / far) * step;
      return true;
    }
    this.x = x;
    this.y = y;
    const isIn = this.to >= 0;
    this.to = isIn ? (this.to + 1) % this.card.round.length : this.to + 1;
    if (isIn) this.stays = STAYS.least + dice(this.id, 3 + this.turns++) * (STAYS.most - STAYS.least);
    return !isIn;
  }

  private hammer(dt: number): void {
    const before = Math.floor((this.hammers - BLOW.at) / BLOW.every);
    this.hammers += dt;
    if (Math.floor((this.hammers - BLOW.at) / BLOW.every) === before) return;
    play(BLOW.sound, { x: this.x, y: this.y });
    this.scene.fx.puff(this.x + this.flip * 13, this.y - 12, SPARK, 2, 34, 60);
  }
}
const SPARK = 0xffe2a6;

export class Neighbours {
  private readonly all: readonly Neighbour[];
  private cheers = 0;

  constructor(scene: Scene, cards: readonly NeighbourCard[]) {
    this.all = cards.map((card, i) => new Neighbour(scene, card, i));
  }

  hide(): void {
    for (const one of this.all) one.hide();
    this.cheers = 0;
  }

  /** A level is finished. */
  cheer(): void {
    this.cheers = CHEERS;
  }

  /** `inn`: those of the inn. `ends`: the beast is about to leave. */
  draw(dt: number, levels: number, inn: number, ahead: number, works: boolean, ends: boolean, anew: boolean): void {
    this.cheers = Math.max(0, this.cheers - dt);
    const cheers = ends || this.cheers > 0;
    for (const one of this.all) one.draw(dt, one.card.hosts ? inn : levels, ahead, works, cheers, anew);
  }
}
