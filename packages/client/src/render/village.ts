import type { Container } from 'pixi.js';
import { worksOf, type BuildingId, type Village as Rebuilt } from '@ce/shared';
import { BUILDING_CARDS, FOUNTAIN_CARD, LAND } from '../entities/buildings.ts';
import { createStance, pose, type Clip } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';

/** Further than this from where it stops, nothing of it is on any screen. */
const SEEN = 900;

interface Standing {
  figure: Figure;
  x: number;
  y: number;
  clip: (village: Rebuilt) => Clip | null;
}

/** The village where the beast rests. It comes with the land, and it is as the group has left it. */
export class Village {
  private readonly land: Figure;
  private readonly all: Standing[];
  private readonly stance = createStance();
  private readonly scene: Scene;

  /** In `land`: over the land, and under the beast. */
  constructor(scene: Scene, land: Container) {
    this.scene = scene;
    const { assets, layers } = scene;
    const nothing = assets.sprite('px');
    this.land = new Figure(layers, nothing, land);
    this.all = [{ figure: new Figure(layers, nothing), ...FOUNTAIN_CARD.at, clip: () => FOUNTAIN_CARD.clip }];
    for (const [key, { at, stages, sign }] of Object.entries(BUILDING_CARDS)) {
      const id = Number(key) as BuildingId;
      const levelOf = (village: Rebuilt): number => worksOf(village, id).level;
      this.all.push(
        {
          figure: new Figure(layers, nothing),
          ...at,
          clip: (village) => stages[Math.min(levelOf(village), stages.length - 1)],
        },
        {
          figure: new Figure(layers, nothing),
          ...sign.at,
          clip: (village) => (levelOf(village) === 0 ? sign.clip : null),
        },
      );
    }
  }

  /** `ahead`: units of land until the beast is beside it. Null if it is not on its way there. */
  draw(village: Rebuilt | null, ahead: number): void {
    const { assets, time } = this.scene,
      { stance } = this;
    if (!village || ahead > SEEN) {
      this.land.hide();
      for (const { figure } of this.all) figure.hide();
      return;
    }
    stance.time = time;
    pose(assets, this.land, LAND.clip, LAND.at.x + ahead, LAND.at.y, stance);
    for (const { figure, x, y, clip } of this.all) {
      const now = clip(village);
      if (!now) {
        figure.hide();
        continue;
      }
      pose(assets, figure, now, x + ahead, y, stance);
      figure.depth = y;
    }
  }
}
