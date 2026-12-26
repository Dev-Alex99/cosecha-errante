import type { Sprite } from 'pixi.js';
import { PLOTS, Stage } from '@ce/shared';
import { growthOf } from '../entities/card.ts';
import { CROP_CARDS } from '../entities/index.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { addSprite, type Scene } from './layers.ts';
import { lerp, type FrameData } from './moment.ts';

/** Part of its life in which what lies on the ground blinks: 5 of its 25 seconds. */
const LAST = 0.2;

/** The plots with what grows in them, and the crops lying on the shell. */
export class Farm {
  private readonly soils: Sprite[] = [];
  private readonly plants: Figure[] = [];
  private readonly pickups: Figure[] = [];
  private readonly marker: Sprite;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    const { assets, layers } = scene;
    for (const { x, y } of PLOTS) {
      const soil = addSprite(layers.soil, assets.sprite('soilDry'));
      soil.position.set(x, y);
      this.soils.push(soil);
      this.plants.push(new Figure(layers, assets.sprite('px')));
    }
    this.marker = addSprite(layers.marks, assets.sprite('ring'));
    this.marker.scale.set(0.28);
    this.marker.visible = false;
  }

  drawPlots({ b, hintPlot }: FrameData): void {
    const { assets, lights, time } = this.scene;
    this.stance.time = time;
    for (let i = 0; i < PLOTS.length; i++) {
      const { x, y } = PLOTS[i],
        plot = b.plots[i],
        plant = this.plants[i];
      this.soils[i].texture = assets.sprite(plot.stage >= Stage.Growing ? 'soilWet' : 'soilDry');
      const growth = growthOf(plot);
      if (growth === null) {
        plant.hide();
        continue;
      }
      const card = CROP_CARDS[plot.crop];
      this.stance.id = i;
      this.stance.progress = plot.progress;
      pose(assets, plant, card.clips[growth], x, y + 6, this.stance);
      plant.depth = y + 5;
      const light = card.lights[growth];
      if (light) lights.add(x, y, light);
    }
    this.marker.visible = hintPlot >= 0;
    if (hintPlot >= 0) {
      this.marker.position.set(PLOTS[hintPlot].x, PLOTS[hintPlot].y);
      this.marker.alpha = 0.55 + Math.sin(time * 6) * 0.25;
    }
  }

  drawPickups({ a, b, t }: FrameData): void {
    const { assets, layers, time } = this.scene;
    let n = 0;
    for (const p of b.pickups.values()) {
      const s = (this.pickups[n] ??= new Figure(layers, assets.sprite('px')));
      n++;
      const o = a.pickups.get(p.id) ?? p;
      this.stance.id = p.id;
      pose(assets, s, CROP_CARDS[p.crop].pickup, lerp(o.x, p.x, t), lerp(o.y, p.y, t) + 3, this.stance);
      s.depth = p.y;
      // About to disappear.
      if (p.life < LAST && Math.sin(time * 20) < 0) s.hide();
    }
    for (let i = n; i < this.pickups.length; i++) this.pickups[i].hide();
  }
}
