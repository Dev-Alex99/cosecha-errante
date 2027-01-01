import type { Container, Sprite } from 'pixi.js';
import { lengthOf } from '../art/timeline.ts';
import type { Kit } from './kit.ts';

/** How many clouds of dust can be seen at once. */
export const PUFFS = 22;

/** The dust that the beast raises. */
export class Puffs {
  private readonly all: Sprite[];
  private readonly kit: Kit;
  /** How many of them this frame has. */
  private used = 0;

  constructor(kit: Kit, parent: Container) {
    this.kit = kit;
    this.all = kit.many(PUFFS, parent);
  }

  /** Before any of them in each frame, and after the last one. */
  begin(): void {
    this.used = 0;
  }
  rest(): void {
    while (this.used < PUFFS) this.all[this.used++].visible = false;
  }
  get isFull(): boolean {
    return this.used === PUFFS;
  }

  raise(x: number, y: number, ticks: number, tint: number): void {
    if (this.isFull) return;
    const { kit } = this,
      s = this.all[this.used++],
      art = kit.assets.clip('smoke.earth');
    kit.wear(s, ticks >= 0 && ticks < lengthOf(art.timeline) ? kit.at(art, ticks) : null);
    s.position.set(Math.round(x), y);
    s.tint = tint;
  }
}
