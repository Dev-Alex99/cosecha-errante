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

  /** `forest`: how far from the heart they are open anyway. */
  draw(dt: number, content: boolean, forest = 0): void {
    const { stance, clumps } = this,
      { assets, time } = this.scene;
    this.reach = Math.max(0, Math.min(this.furthest, this.reach + (content ? dt : -dt) * SPREAD));
    stance.time = time;
    for (let i = 0; i < clumps.length; i++) {
      const one = clumps[i];
      one.open = Math.max(0, Math.min(1, one.open + (one.far <= Math.max(this.reach, forest) ? dt : -dt) / OPENS));
      if (one.open === 0) {
        one.figure.hide();
        continue;
      }
      const flower = FLOWERS[i % FLOWERS.length];
      if (one.open === 1) {
        stance.id = i;
        pose(assets, one.figure, flower[1], one.x, one.y, stance);
      } else {
        const art = assets.clip(flower[0].clip);
        one.figure.draw(art, frameAt(art.timeline, one.open * lengthOf(art.timeline)), one.x, one.y, stance);
      }
    }
  }
}
