import { DT, SHOTS, type ShotKind, type Snapshot } from '@ce/shared';
import { ENEMY_CARDS, SHOT_CARDS } from '../entities/index.ts';
import { laneOf } from '../entities/victim.ts';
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
  /** Those that the ground is seen through. */
  private readonly mists: Figure[] = [];
  private hazy = 0;
  /** What some of them have in front. */
  private readonly fronts: Figure[] = [];
  private ahead = 0;
  /** Those that stand among the bodies. */
  private readonly posts: Figure[] = [];
  private standing = 0;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  draw(f: FrameData): void {
    const { a, b, t, me, ghosts } = f;
    this.used = this.lying = this.hazy = this.ahead = this.standing = 0;
    this.stance.time = this.scene.time;
    for (const s of b.shots.values()) {
      // Los disparos propios ya se ven como «fantasmas» predichos, sin esperar a la red.
      if (s.owner === me && SHOTS[s.kind].predicted) continue;
      const o = a.shots.get(s.id);
      if (!present(f, o)) continue;
      const { x, y } = o ?? s,
        ticks = Math.max(1, b.tick - a.tick);
      this.drawOne(b, s.kind, lerp(x, s.x, t), lerp(y, s.y, t), s.life, (s.x - x) / ticks, (s.y - y) / ticks);
    }
    // One that stands is there until the moment in which its end is told.
    for (const s of a.shots.values())
      if (t < 1 && SHOT_CARDS[s.kind].stands && !b.shots.has(s.id)) this.drawOne(b, s.kind, s.x, s.y, s.life, 0, 0);
    for (const g of ghosts) this.drawOne(b, g.kind, g.x, g.y, g.life, g.vx * DT, g.vy * DT);
    for (let i = this.used; i < this.figures.length; i++) this.figures[i].hide();
    for (let i = this.lying; i < this.pools.length; i++) this.pools[i].hide();
    for (let i = this.hazy; i < this.mists.length; i++) this.mists[i].hide();
    for (let i = this.ahead; i < this.fronts.length; i++) this.fronts[i].hide();
    for (let i = this.standing; i < this.posts.length; i++) this.posts[i].hide();
  }

  private next(): Figure {
    const { assets, layers } = this.scene;
    return (this.figures[this.used++] ??= new Figure(layers, assets.sprite('px'), layers.shots));
  }

  /** Whether something on the ground warns or hurts somewhere in the ellipse: a stain, the place of a blow or a way. */
  private hides(b: Snapshot, x: number, y: number, rx: number, ry: number): boolean {
    // A stain is about as big as a cloud.
    for (const s of b.shots.values()) {
      const { flat, sheer } = SHOT_CARDS[s.kind];
      if (flat && !sheer && Math.abs(s.x - x) < rx * 2 && Math.abs(s.y - y) < ry * 2) return true;
    }
    for (const e of b.enemies.values()) {
      // A way crosses the whole shell.
      if (laneOf(e, e.state, b)) return true;
      const ring = ENEMY_CARDS[e.kind].rings?.[e.state];
      if (ring === undefined) continue;
      const far = typeof ring === 'object' ? ring[1] : ring;
      if (Math.abs(e.x - x) < rx + far && Math.abs(e.y - y) < ry + far) return true;
    }
    return false;
  }

  /** `dx` and `dy`: what it goes forward in a tick, or 0 if nobody knows yet. */
  private drawOne(b: Snapshot, kind: ShotKind, x: number, y: number, life: number, dx: number, dy: number): void {
    const { assets, lights } = this.scene;
    const { clip, ends, flat, sheer = 1, front, yields, stands, light, arc, tail } = SHOT_CARDS[kind];
    this.stance.left = life;
    if (flat) {
      this.stance.lift = 0;
      const { layers } = this.scene;
      const empty = assets.sprite('px');
      const pool =
        sheer < 1
          ? (this.mists[this.hazy++] ??= new Figure(layers, empty, layers.mist))
          : (this.pools[this.lying++] ??= new Figure(layers, empty, layers.emit));
      pose(assets, pool, ends && life <= ends.ticks ? ends.clip : clip, x, y, this.stance);
      const over = yields && this.hides(b, x, y, yields.rx, yields.ry) ? yields : null;
      pool.body.alpha = over?.body ?? sheer;
      if (front) {
        const ahead = (this.fronts[this.ahead++] ??= new Figure(layers, empty, layers.shots));
        pose(assets, ahead, ends && life <= ends.ticks ? front.ends : front.clip, x, y, this.stance);
        ahead.body.alpha = over?.front ?? sheer;
      }
      if (light) lights.add(x, y, light);
      return;
    }
    if (stands) {
      this.stance.lift = 0;
      const { worn } = stands,
        gone = Math.floor((1 - life / stands.life) * worn.length);
      const post = (this.posts[this.standing++] ??= new Figure(this.scene.layers, assets.sprite('px')));
      const look = ends && life <= ends.ticks ? ends.clip : worn[Math.max(0, Math.min(worn.length - 1, gone))];
      pose(assets, post, look, x, y, this.stance);
      post.depth = y + stands.over;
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
