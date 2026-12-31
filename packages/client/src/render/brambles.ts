import { Awakened, PLOTS, Stage, TICK_RATE, type AwakenedKind, type EnemyKind, type PlotView } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import type { Actor } from './actors.ts';
import { play, playOnce, pose, type Stance } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** As a collar, on each plant that wakes up with it. */
const COLLARS: Readonly<Record<AwakenedKind, ClipName>> = {
  [Awakened.Corn]: 'thorns.corn',
  [Awakened.Chili]: 'thorns.chili',
  [Awakened.Pumpkin]: 'thorns.pumpkin',
  [Awakened.Onion]: 'thorns.onion',
};
const COLLAR = Object.fromEntries(Object.entries(COLLARS).map(([kind, clip]) => [kind, play(clip)]));
const STILL = play('thorns.still');
const BRISTLES = play('thorns.bristles');

/** What tells everybody that a plant grows wild: a bramble around it, and the same on whoever wakes up from it. */
export class Brambles {
  private readonly figures: Figure[] = [];
  /** Whether there was one in each plot, and since when there is or there is not, in seconds. */
  private readonly was: boolean[] = [];
  private readonly turnedAt: number[] = [];
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** It grows when it appears and falls to pieces with its plant. What was there from the start does neither. */
  plot(i: number, { wild, stage }: PlotView, stance: Stance): void {
    const { assets, layers, time } = this.scene,
      { x, y } = PLOTS[i],
      bramble = (this.figures[i] ??= new Figure(layers, assets.sprite('px')));
    if (this.was[i] !== wild) {
      this.turnedAt[i] = this.was[i] === undefined ? -Infinity : time;
      this.was[i] = wild;
    }
    const age = (time - this.turnedAt[i]) * TICK_RATE;
    stance.id = i;
    if (wild) {
      if (!playOnce(bramble, assets.clip('thorns.grows'), age, x, y + 6, stance))
        pose(assets, bramble, stage === Stage.Restless ? BRISTLES : STILL, x, y + 6, stance);
    } else if (stage !== Stage.Empty) bramble.hide();
    else playOnce(bramble, assets.clip('thorns.falls'), age, x, y + 6, stance);
    // In front of the plant and of its wicker.
    bramble.depth = y + 6.5;
  }

  /** On whoever has just been drawn there, with its feet at `y`. */
  wear(s: Actor, kind: EnemyKind, x: number, y: number, stance: Stance): void {
    const { assets, layers } = this.scene;
    s.collar ??= new Figure(layers, assets.sprite('px'));
    pose(assets, s.collar, COLLAR[kind], x, y, stance);
    s.collar.depth = s.y + 0.005;
  }
}
