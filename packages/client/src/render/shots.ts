import { SHOTS, type ShotKind } from '@ce/shared';
import { SHOT_CARDS } from '../entities/index.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import { lerp, present, type FrameData } from './moment.ts';

/** They fly at the height of the chest. */
const HEIGHT = 5;

export class Shots {
  private readonly figures: Figure[] = [];
  private used = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  draw(f: FrameData): void {
    const { a, b, t, me, ghosts } = f;
    this.used = 0;
    this.stance.time = this.scene.time;
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === me && SHOTS[s.kind].predicted) continue;
      const o = a.shots.get(s.id);
      if (present(f, o)) this.drawOne(s.kind, lerp(o?.x ?? s.x, s.x, t), lerp(o?.y ?? s.y, s.y, t), s.life);
    }
    for (const g of ghosts) this.drawOne(g.kind, g.x, g.y, g.life);
    for (let i = this.used; i < this.figures.length; i++) this.figures[i].hide();
  }

  private drawOne(kind: ShotKind, x: number, y: number, life: number): void {
    const { assets, layers, lights } = this.scene;
    const s = (this.figures[this.used] ??= new Figure(layers, assets.sprite('px'), {
      parent: layers.shots,
      hold: 0.5,
    }));
    this.used++;
    const { clip, light, arc } = SHOT_CARDS[kind];
    this.stance.left = life;
    this.stance.lift = arc ? HEIGHT * (life / arc.ticks) + Math.sin((life / arc.ticks) * Math.PI) * arc.height : HEIGHT;
    pose(assets, s, clip, x, y, this.stance);
    if (light) lights.add(x, y, light);
  }
}
