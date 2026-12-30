import { TICK_RATE } from '@ce/shared';
import { flowering } from '../art/land.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { FLOWERS } from '../entities/land.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** Units per second at which the flowers open, from the heart out. They shut the other way round. */
const SPREAD = 260;
/** Seconds that a clump takes. */
const OPENS = 16 / TICK_RATE;

interface Clump {
  figure: Figure;
  x: number;
  y: number;
  far: number;
  /** From 0, shut, to 1. */
  open: number;
}

/** The flowers that cover the shell while the beast is content. */
export class Blooms {
  private readonly clumps: Clump[];
  private readonly furthest: number;
  /** How far from the heart they are open. */
  private reach = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  /** On top of what `layers.land` already has. */
  constructor(scene: Scene) {
    this.scene = scene;
    const { assets, layers } = scene;
    const places = flowering();
    this.clumps = places.map((place) => ({
      ...place,
      figure: new Figure(layers, assets.sprite('px'), layers.land),
      open: 0,
    }));
    this.furthest = Math.max(...places.map(({ far }) => far));
  }

  draw(dt: number, content: boolean): void {
    const { stance, clumps } = this,
      { assets, time } = this.scene;
    this.reach = Math.max(0, Math.min(this.furthest, this.reach + (content ? dt : -dt) * SPREAD));
    stance.time = time;
    for (let i = 0; i < clumps.length; i++) {
      const one = clumps[i],
        opens = content && one.far <= this.reach,
        shuts = !content && one.far >= this.reach;
      if (opens) one.open = Math.min(1, one.open + dt / OPENS);
      else if (shuts) one.open = Math.max(0, one.open - dt / OPENS);
      const [opening, open] = FLOWERS[i % FLOWERS.length];
      if (one.open === 0) one.figure.hide();
      else if (one.open === 1) {
        stance.id = i;
        pose(assets, one.figure, open, one.x, one.y, stance);
      } else {
        const art = assets.clip(opening.clip);
        one.figure.draw(art, frameAt(art.timeline, one.open * lengthOf(art.timeline)), one.x, one.y, stance);
      }
    }
  }
}
