import type { Sprite } from 'pixi.js';
import type { PlayerView } from '@ce/shared';
import { PLAYER_CARDS, bearingOf } from '../entities/player.ts';
import { Actors, showBar } from './actors.ts';
import { createStance, pose } from './clips.ts';
import { addSprite, type Scene } from './layers.ts';
import { lerp, playerOf, type FrameData } from './moment.ts';

export class Players {
  private readonly actors: Actors;
  private readonly arrow: Sprite;
  private readonly stance = createStance();
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.actors = new Actors(scene);
    this.arrow = addSprite(scene.layers.shots, scene.assets.sprite('arrow'));
    this.arrow.visible = false;
  }

  draw(f: FrameData): void {
    const { a, b, t, me, x, y, aim } = f;
    for (const p of b.players) {
      const o = playerOf(a, p.id) ?? p;
      if (p.id === me) this.drawOne(p, x, y, aim);
      else this.drawOne(p, lerp(o.x, p.x, t), lerp(o.y, p.y, t), p.aim);
    }
    this.actors.sweep();

    const mine = playerOf(b, me);
    this.arrow.visible = !!mine && !mine.downed;
    this.arrow.position.set(x + Math.cos(aim) * 17, y - 5 + Math.sin(aim) * 17);
    this.arrow.rotation = aim;
  }

  private drawOne(p: PlayerView, x: number, y: number, aim: number): void {
    const { assets, lights, fx, time, frame } = this.scene;
    const { stance } = this;
    const card = PLAYER_CARDS[p.id],
      bearing = bearingOf(p);
    const s = this.actors.get(p.id);
    stance.time = time;
    stance.id = p.id;
    stance.flip = Math.cos(aim) < 0 ? -1 : 1;
    stance.moving = p.moving;
    stance.color = card.color;
    pose(assets, s.figure, card.clips[bearing], x, y + 6, stance);
    s.figure.depth = y;
    const dashing = p.dashT > 0;
    s.figure.alpha = p.absent ? 0.35 : p.invuln && !dashing && Math.sin(time * 40) > 0 ? 0.45 : 1;
    s.shadow.visible = !s.figure.grounded;
    s.shadow.position.set(x, y + 6);
    s.ring.visible = true;
    s.ring.position.set(x, y + 5);
    s.ring.scale.set(0.2 + (p.downed ? 0.12 + p.revive * 0.2 : 0), 0.1 + (p.downed ? 0.06 + p.revive * 0.1 : 0));
    s.ring.tint = p.downed ? 0xffffff : card.color;
    showBar(s, x, y - 15, p.hp / 100, 0x7cc254, p.hp < 100 && !p.downed);
    if (dashing && frame % 2 === 0) fx.puff(x, y + 4, 0xe8dcc0, 1, 8);
    lights.add(x, y, card.light);
  }
}
