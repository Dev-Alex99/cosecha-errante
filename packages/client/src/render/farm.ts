import type { Sprite } from 'pixi.js';
import { PLOTS, Stage, type PickupView } from '@ce/shared';
import { LAST } from '../changes.ts';
import { growthOf } from '../entities/card.ts';
import { CROP_CARDS } from '../entities/index.ts';
import { SOIL } from '../entities/land.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import { arrived, lerp, present, type FrameData } from './moment.ts';

/** The plots with what grows in them, and the crops lying on the shell. */
export class Farm {
  private readonly soils: Sprite[] = [];
  private readonly plants: Figure[] = [];
  private readonly pickups: Figure[] = [];
  private shown = 0;
  private readonly marker: Sprite;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    const { assets, layers } = scene;
    for (const { x, y } of PLOTS) {
      const soil = crisp(addSprite(layers.soil, assets.sprite(SOIL.dry)));
      soil.position.set(x, y);
      this.soils.push(soil);
      this.plants.push(new Figure(layers, assets.sprite('px')));
    }
    this.marker = addSprite(layers.marks, assets.sprite('ring'));
    this.marker.scale.set(0.28);
    this.marker.visible = false;
  }

  drawPlots({ plots, hintPlot }: FrameData): void {
    const { assets, lights, time } = this.scene;
    this.stance.time = time;
    for (let i = 0; i < PLOTS.length; i++) {
      const { x, y } = PLOTS[i],
        plot = plots[i],
        plant = this.plants[i];
      this.soils[i].texture = assets.sprite(plot.stage >= Stage.Growing ? SOIL.wet : SOIL.dry);
      const growth = growthOf(plot);
      if (growth === null) {
        plant.hide();
        continue;
      }
      const card = CROP_CARDS[plot.crop];
      this.stance.id = i;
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

  drawPickups(f: FrameData): void {
    const { a, b, t } = f;
    this.shown = 0;
    for (const p of b.pickups.values()) {
      const o = a.pickups.get(p.id);
      if (present(f, o)) this.drawPickup(p, lerp(o?.x ?? p.x, p.x, t), lerp(o?.y ?? p.y, p.y, t));
    }
    // Whatever somebody took between the two is still there until it is seen.
    if (!arrived(f)) for (const p of a.pickups.values()) if (!b.pickups.has(p.id)) this.drawPickup(p, p.x, p.y);
    for (let i = this.shown; i < this.pickups.length; i++) this.pickups[i].hide();
  }

  private drawPickup({ id, crop, life }: PickupView, x: number, y: number): void {
    const { assets, layers } = this.scene;
    const s = (this.pickups[this.shown] ??= new Figure(layers, assets.sprite('px')));
    this.shown++;
    this.stance.time = this.scene.time;
    this.stance.id = id;
    const { lie, last } = CROP_CARDS[crop].pickup;
    pose(assets, s, life < LAST ? last : lie, x, y + 3, this.stance);
    s.depth = y;
  }
}
