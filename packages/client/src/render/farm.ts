import type { Sprite } from 'pixi.js';
import { PLOTS, Stage } from '@ce/shared';
import { growthOf } from '../entities/card.ts';
import { CROP_CARDS } from '../entities/index.ts';
import { createStance, pose } from './clips.ts';
import { addSprite, type Scene } from './layers.ts';
import { lerp, type FrameData } from './moment.ts';

/** The plots with what grows in them, and the crops lying on the shell. */
export class Farm {
  private readonly soils: Sprite[] = [];
  private readonly plants: Sprite[] = [];
  private readonly pickups: Sprite[] = [];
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
      const plant = addSprite(layers.bodies, assets.sprite('px'), 0.5, 1);
      plant.zIndex = y + 5;
      plant.visible = false;
      this.plants.push(plant);
    }
    this.marker = addSprite(layers.soil, assets.sprite('ring'));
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
      plant.visible = growth !== null;
      if (growth === null) continue;
      const card = CROP_CARDS[plot.crop];
      this.stance.id = i;
      this.stance.progress = plot.progress;
      pose(assets, plant, card.clips[growth], x, y + 6, this.stance);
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
    const { assets, layers } = this.scene;
    let n = 0;
    for (const p of b.pickups.values()) {
      const s = (this.pickups[n] ??= addSprite(layers.bodies, assets.sprite('px'), 0.5, 1));
      n++;
      const o = a.pickups.get(p.id) ?? p;
      s.visible = true;
      s.zIndex = p.y;
      this.stance.id = p.id;
      pose(assets, s, CROP_CARDS[p.crop].pickup, lerp(o.x, p.x, t), lerp(o.y, p.y, t) + 3, this.stance);
    }
    for (let i = n; i < this.pickups.length; i++) this.pickups[i].visible = false;
  }
}
