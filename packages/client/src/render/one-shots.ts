import type { ClipArt } from '../art/atlas.ts';
import { TICK_RATE } from '@ce/shared';
import type { Container } from 'pixi.js';
import { createStance, playOnce } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

interface OneShot {
  figure: Figure;
  /** Null when it is free for the next one. */
  art: ClipArt | null;
  x: number;
  y: number;
  lift: number;
  flip: 1 | -1;
  since: number;
  /** See `Fx.guess`. */
  guess: number;
}

interface How {
  flip?: 1 | -1;
  lift?: number;
  /** Ticks until it starts. */
  after?: number;
  guess?: number;
}

/** What plays whole at a point, even if whoever did it is gone: the death of an enemy, what is seen of a blow. */
export class OneShots {
  private readonly all: OneShot[] = [];
  private readonly stance = createStance();
  private readonly scene: Scene;
  private readonly parent: Container | null;

  /** Another `parent` for what does not stand among the bodies. */
  constructor(scene: Scene, parent: Container | null = null) {
    this.scene = scene;
    this.parent = parent;
  }

  /** The point is where its feet go. */
  add(art: ClipArt, x: number, y: number, { flip = 1, lift = 0, after = 0, guess = 0 }: How = {}): void {
    const { layers, assets, time } = this.scene,
      since = time + after / TICK_RATE;
    let one = this.all.find((o) => o.art === null);
    if (!one) {
      one = { figure: new Figure(layers, assets.sprite('px'), this.parent), art, x, y, lift, flip, since, guess };
      this.all.push(one);
    }
    Object.assign(one, { art, x, y, lift, flip, since, guess });
  }

  /** It never happened. Without a number, none of it did. */
  undo(guess?: number): void {
    for (const one of this.all)
      if (one.art && (guess ?? one.guess) === one.guess) {
        one.art = null;
        one.figure.hide();
      }
  }

  draw(): void {
    const { stance } = this,
      { time } = this.scene;
    for (let i = 0; i < this.all.length; i++) {
      const one = this.all[i];
      if (!one.art) continue;
      // It has been asked for, but its moment has not come.
      if (time < one.since) {
        one.figure.hide();
        continue;
      }
      stance.flip = one.flip;
      stance.lift = one.lift;
      if (!playOnce(one.figure, one.art, (time - one.since) * TICK_RATE, one.x, one.y, stance)) one.art = null;
      one.figure.depth = one.y;
    }
  }
}
