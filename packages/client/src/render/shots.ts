import type { Sprite } from 'pixi.js';
import { SHOTS, type ShotKind } from '@ce/shared';
import { SHOT_CARDS } from '../entities/index.ts';
import { createStance, pose } from './clips.ts';
import { addSprite, type Scene } from './layers.ts';
import { lerp, type FrameData } from './moment.ts';

/** They fly at the height of the chest. */
const HEIGHT = 5;

export class Shots {
  private readonly sprites: Sprite[] = [];
  private used = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  draw({ a, b, t, me, ghosts }: FrameData): void {
    this.used = 0;
    this.stance.time = this.scene.time;
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === me && SHOTS[s.kind].predicted) continue;
      const o = a.shots.get(s.id) ?? s;
      this.drawOne(s.kind, lerp(o.x, s.x, t), lerp(o.y, s.y, t), s.life);
    }
    for (const g of ghosts) this.drawOne(g.kind, g.x, g.y, g.life);
    for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }

  private drawOne(kind: ShotKind, x: number, y: number, life: number): void {
    const { assets, layers, lights } = this.scene;
    const s = (this.sprites[this.used] ??= addSprite(layers.shots, assets.sprite('px')));
    this.used++;
    const { clip, light } = SHOT_CARDS[kind];
    this.stance.left = life;
    s.visible = true;
    pose(assets, s, clip, x, y - HEIGHT, this.stance);
    if (light) lights.add(x, y, light);
  }
}
