import { TICK_RATE } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { HEART } from '../entities/beast.ts';
import type { Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

// What covers the heart of a beast that has eaten a turnip, and hurts whoever bites it. It arrives with the part of the
// code of the turnip, and nobody else pays for it.

/** Ticks before the end in which it is seen that they are going. */
const LAST = 2 * TICK_RATE;

export class Thorns {
  private figure: Figure | null = null;
  private clip: ClipName | null = null;
  private since = 0;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** In each frame. `left`: the ticks that they still have. */
  draw(left: number, stance: Stance): void {
    const { assets, layers, time } = this.scene,
      { clip } = this,
      ticks = (time - this.since) * TICK_RATE;
    const over = clip === null || ticks >= lengthOf(assets.clip(clip).timeline);
    let now = clip;
    if (left === 0) now = clip === null || (clip === 'spiky-heart.falls' && over) ? null : 'spiky-heart.falls';
    else if (clip === null || clip === 'spiky-heart.falls') now = 'spiky-heart.grows';
    else if (clip !== 'spiky-heart.grows' || over) now = left < LAST ? 'spiky-heart.thin' : 'spiky-heart.stays';
    if (now !== clip) {
      this.clip = now;
      this.since = time;
    }
    if (now === null) {
      this.figure?.hide();
      return;
    }
    this.figure ??= new Figure(layers, assets.sprite('px'));
    const art = assets.clip(now);
    this.figure.draw(art, frameAt(art.timeline, (time - this.since) * TICK_RATE), 0, HEART, stance);
    // Over the heart, and under whoever is in front of it.
    this.figure.depth = 4.01;
  }
}
