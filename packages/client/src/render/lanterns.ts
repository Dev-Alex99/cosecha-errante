import { lantern } from '../entities/land.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** How dark it is when the first one is lit, and how much more it takes for each of the others. */
const FIRST = 0.25,
  NEXT = 0.07;
/** What each one takes to shine in full. */
const KINDLE = 0.12;

/** Which ones are lit, from the heart out. */
const ORDER = lantern.places.toSorted((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
const turnOf = lantern.places.map((one) => ORDER.indexOf(one));

/** The lanterns of the farm. At nightfall they are lit one by one, and at dawn they go out the other way round. */
export class Lanterns {
  /** Those that the White Hunger has put out. */
  dimmed: readonly number[] = [];
  /** How much is left of their light by day, from 0 to 1: they go out one by one. */
  kept = 0;
  private readonly figures: Figure[];
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.figures = lantern.places.map(() => new Figure(scene.layers, scene.assets.sprite('px')));
  }

  draw(): void {
    const { assets, lights, time } = this.scene;
    const { clips, light, places } = lantern;
    this.stance.time = time;
    for (let i = 0; i < places.length; i++) {
      const { x, y } = places[i],
        shining = this.dimmed.includes(i)
          ? 0
          : Math.min(1, (Math.max(lights.dark, this.kept) - FIRST - turnOf[i] * NEXT) / KINDLE);
      // Each one flickers at its own time.
      this.stance.id = i;
      pose(assets, this.figures[i], shining > 0 ? clips.lit : clips.out, x, y, this.stance);
      this.figures[i].depth = y;
      if (shining > 0) lights.add(x, y, light, 1, shining);
    }
  }
}
