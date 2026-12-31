import { DT, SHOTS, type ShotKind } from '@ce/shared';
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
  /** Those that lie on the ground. */
  private readonly pools: Figure[] = [];
  private lying = 0;
  /** What some of them have in front. */
  private readonly fronts: Figure[] = [];
  private ahead = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  draw(f: FrameData): void {
    const { a, b, t, me, ghosts } = f;
    this.used = this.lying = this.ahead = 0;
    this.stance.time = this.scene.time;
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === me && SHOTS[s.kind].predicted) continue;
      const o = a.shots.get(s.id);
      if (!present(f, o)) continue;
      const { x, y } = o ?? s,
        ticks = Math.max(1, b.tick - a.tick);
      this.drawOne(s.kind, lerp(x, s.x, t), lerp(y, s.y, t), s.life, (s.x - x) / ticks, (s.y - y) / ticks);
    }
    for (const g of ghosts) this.drawOne(g.kind, g.x, g.y, g.life, g.vx * DT, g.vy * DT);
    for (let i = this.used; i < this.figures.length; i++) this.figures[i].hide();
    for (let i = this.lying; i < this.pools.length; i++) this.pools[i].hide();
    for (let i = this.ahead; i < this.fronts.length; i++) this.fronts[i].hide();
  }

  private next(): Figure {
    const { assets, layers } = this.scene;
    return (this.figures[this.used++] ??= new Figure(layers, assets.sprite('px'), layers.shots));
  }

  /** `dx` and `dy`: what it goes forward in a tick, or 0 if nobody knows yet. */
  private drawOne(kind: ShotKind, x: number, y: number, life: number, dx: number, dy: number): void {
    const { assets, lights } = this.scene;
    const { clip, ends, flat, sheer = 1, front, light, arc, tail } = SHOT_CARDS[kind];
    this.stance.left = life;
    if (flat) {
      this.stance.lift = 0;
      const { layers } = this.scene;
      const pool = (this.pools[this.lying++] ??= new Figure(layers, assets.sprite('px'), layers.emit));
      pose(assets, pool, ends && life <= ends.ticks ? ends.clip : clip, x, y, this.stance);
      pool.body.alpha = sheer;
      if (front) {
        const over = (this.fronts[this.ahead++] ??= new Figure(layers, assets.sprite('px'), layers.shots));
        pose(assets, over, ends && life <= ends.ticks ? front.ends : front.clip, x, y, this.stance);
        over.body.alpha = sheer;
      }
      if (light) lights.add(x, y, light);
      return;
    }
    this.stance.lift = arc ? HEIGHT * (life / arc.ticks) + Math.sin((life / arc.ticks) * Math.PI) * arc.height : HEIGHT;
    // The end of it first: the shot goes over its tail.
    if (tail && (dx !== 0 || dy !== 0))
      for (let i = tail.clips.length; i > 0; i--) {
        const back = i * tail.every;
        if (back < tail.life - life)
          pose(assets, this.next(), tail.clips[i - 1], x - dx * back, y - dy * back, this.stance);
      }
    pose(assets, this.next(), clip, x, y, this.stance);
    if (light) lights.add(x, y, light);
  }
}
