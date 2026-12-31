import { Crop, TICK_RATE, type CropKind } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { SWALLOWS } from '../entities/beast.ts';
import type { Scene } from './layers.ts';

/** What comes off its head, of the colours of what it has eaten. Corn does nothing to it, so nobody seasons it. */
const MOTES: Readonly<Partial<Record<CropKind, readonly ClipName[]>>> = {
  [Crop.Chili]: ['spice.red', 'spice.gold'],
  [Crop.Pumpkin]: ['spice.gold', 'spice.green'],
};
/** Seconds that it still tastes of it, or longer if what it does to it lasts longer, and between one mote and the next. */
const TASTES = 3,
  EVERY = 0.13;
/** Of its shiver: seconds, and pixels to each side. */
const SHIVER = { seconds: 0.7, reach: 3 } as const;

/** What is seen of the beast when it has eaten something with seasoning, from when it swallows it on. */
export class Savour {
  private motes: readonly ClipName[] | null = null;
  private since = 0;
  private next = 0;
  private count = 0;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  taste(crop: CropKind): void {
    this.motes = MOTES[crop] ?? null;
    this.since = this.next = this.scene.time + SWALLOWS / TICK_RATE;
  }

  /** How far to a side its head is now because it liked it. */
  shiver(): number {
    const { time, calm } = this.scene,
      age = time - this.since;
    if (!this.motes || calm || age < 0 || age > SHIVER.seconds) return 0;
    return Math.round(Math.sin(age * 50) * SHIVER.reach * (1 - age / SHIVER.seconds));
  }

  /** `x` and `y`: its neck. `runs`: it still hurries because of what it ate. */
  draw(x: number, y: number, runs: boolean): void {
    const { time, fx } = this.scene;
    if (!this.motes || time < this.next) return;
    if (time - this.since > TASTES && !runs) {
      this.motes = null;
      return;
    }
    this.next = time + EVERY;
    const i = this.count++;
    // Along the top of its head, never two together. They stay behind, because it walks.
    fx.add(this.motes[i % this.motes.length], x + 16 + ((i * 37) % 76), y - 20 - ((i * 13) % 11), {
      vx: -30,
      vy: -34,
      g: -10,
      life: 1,
      to: 0.6,
    });
  }
}
