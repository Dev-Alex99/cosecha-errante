import { PLOTS, Stage, type PlotView } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import { LAG, SLEEP } from '../entities/vigil.ts';
import { Leaving } from '../leaving.ts';
import type { Stance } from './clips.ts';
import type { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** What is ripe while the beast watches over it: it falls asleep, breathes with the beast and stretches at the end. */
export class Vigil {
  /** Of what is said when it begins and when it is over. */
  readonly leaving = new Leaving();
  /** Of each plot, whether its plant waited the last time that it was seen, and since when it is otherwise. */
  private readonly waits: (boolean | undefined)[] = [];
  private readonly since: number[] = PLOTS.map(() => -Infinity);
  private readonly asleep: boolean[] = [];
  /** How many times each one has breathed. */
  private readonly breaths: number[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** Seconds since that plant started to fall asleep or to wake up. Whoever comes in finds it as it is. */
  private ageOf(i: number, waits: boolean): number {
    const { time } = this.scene;
    if (waits !== this.waits[i]) {
      const isNews = this.waits[i] !== undefined && (waits || this.asleep[i]);
      this.since[i] = isNews ? time + LAG[i] : -Infinity;
      this.waits[i] = waits;
    }
    return time - this.since[i];
  }

  /** Draws that plant in its plot, if it is asleep or on its way. Otherwise false: it is like any other. */
  draw(i: number, { waits, stage, crop }: PlotView, plant: Figure, x: number, y: number, stance: Stance): boolean {
    const { assets, calm } = this.scene,
      age = this.ageOf(i, waits),
      art = assets.clip(CROP_CARDS[crop].asleep);
    // It starts to nod, or to stretch, when its turn comes.
    if (age >= 0) this.asleep[i] = waits;
    const wakes = !waits && age >= 0;
    if (stage < Stage.Ripe || !art.layers.body || (wakes ? age >= SLEEP.stretches : !this.asleep[i])) return false;
    const deep = waits ? Math.min(1, age / SLEEP.nods) : 1;
    plant.draw(art, wakes ? 2 : deep < 1 ? 0 : 1, x, y + 6, stance);
    if (wakes) {
      const part = age / SLEEP.stretches;
      if (!calm) plant.strain(Math.sin(part * 14) * 1.4 * (1 - part), Math.sin(part * Math.PI) * SLEEP.reach, 0xffffff);
      return true;
    }
    const breath = calm ? 0 : this.breathe(i, x, y);
    plant.strain(0, breath * SLEEP.breath.taller * deep, 0xffffff);
    plant.tint(SLEEP.tint(deep));
    this.scene.lights.add(x, y, SLEEP.light, 1 + breath * 0.16, deep * (0.82 + breath * 0.18));
    return true;
  }

  /** From -1 to 1, all of them with the beast: it goes along the shell from its head. Each time, a bit of warmth goes up. */
  private breathe(i: number, x: number, y: number): number {
    const { time, fx } = this.scene;
    const turn = time / SLEEP.breath.every - LAG[i] * 0.4,
      count = Math.floor(turn);
    if (count !== this.breaths[i]) {
      if (this.breaths[i] !== undefined)
        fx.add('px', x + 5, y - 14, { vx: 4, vy: -11, life: 1.8, tint: SLEEP.light.color, from: 1.2, to: 0.5 });
      this.breaths[i] = count;
    }
    return Math.sin(turn * Math.PI * 2);
  }
}
