import type { Sprite } from 'pixi.js';
import { Deed, TICK_RATE, type PlayerView } from '@ce/shared';
import { lengthOf } from '../art/timeline.ts';
import type { Bearing } from '../entities/card.ts';
import { PLAYER_CARDS, PLAYER_HURT, bearingOf, deedCard } from '../entities/player.ts';
import { Actors, showBar, showHurt, type Actor } from './actors.ts';
import { createStance, pose, type Clip } from './clips.ts';
import { addSprite, type Scene } from './layers.ts';
import { bodyAt, createBody, helpedBy, lerp, playerOf, type DeedNow, type FrameData } from './moment.ts';

/** From the centre of a player to their feet. */
const FEET = 6;

export class Players {
  private readonly actors: Actors;
  private readonly arrow: Sprite;
  private readonly stance = createStance();
  private readonly body = createBody();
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
      if (p.id === me) this.drawOne(f, p, x, y, aim);
      else this.drawOne(f, p, lerp(o.x, p.x, t), lerp(o.y, p.y, t), p.aim);
    }
    this.actors.sweep();

    const mine = playerOf(b, me);
    this.arrow.visible = !!mine && !mine.downed;
    this.arrow.position.set(x + Math.cos(aim) * 17, y - 5 + Math.sin(aim) * 17);
    this.arrow.rotation = aim;
  }

  /** A blow reached that player. */
  struck(id: number): void {
    this.actors.get(id).hurtAt = this.scene.time;
  }

  private drawOne(f: FrameData, p: PlayerView, x: number, y: number, aim: number): void {
    const { lights, fx, time, frame } = this.scene;
    const { stance } = this;
    const card = PLAYER_CARDS[p.id];
    const body = bodyAt(f, p, this.body);
    const bearing = bearingOf(body, helpedBy(f, p, x, y) !== undefined, f.b.phase);
    const s = this.actors.get(p.id);
    s.x = x;
    s.y = y;
    if (s.doing !== bearing) {
      s.doing = bearing;
      s.doingSince = time;
    }
    stance.time = time;
    stance.id = p.id;
    stance.flip = Math.cos(aim) < 0 ? -1 : 1;
    stance.moving = body.moving;
    stance.color = card.color;
    stance.feet = FEET;
    this.drawBody(s, card.clips[bearing], bearing, body.deed, p.revive);
    s.figure.depth = y;
    showHurt(this.scene, s, PLAYER_HURT.clip, stance);
    const dashing = body.dashT > 0;
    s.figure.alpha = p.absent ? 0.35 : p.invuln && !dashing && Math.sin(time * 40) > 0 ? 0.45 : 1;
    s.shadow.visible = !s.figure.grounded;
    s.shadow.position.set(x, y + FEET);
    s.ring.visible = true;
    s.ring.position.set(x, y + 5);
    s.ring.scale.set(0.2 + (p.downed ? 0.12 + p.revive * 0.2 : 0), 0.1 + (p.downed ? 0.06 + p.revive * 0.1 : 0));
    s.ring.tint = p.downed ? 0xffffff : card.color;
    showBar(s, x, y - 15, p.hp / 100, 0x7cc254, p.hp < 100 && !p.downed);
    if (dashing && frame % 2 === 0) fx.puff(x, y + 4, 0xe8dcc0, 1, 8);
    lights.add(x, y, card.light);
  }

  /** What they go on doing, and over it what they have just done. */
  private drawBody(s: Actor, clip: Clip, bearing: Bearing, { deed, crop, age }: DeedNow, revive: number): void {
    const { assets, time } = this.scene;
    const { stance } = this;
    const gesture = canGesture(bearing, deed) ? deedCard(deed, crop)?.gesture : undefined;
    const ticks = !gesture ? 0 : 'clip' in gesture ? lengthOf(assets.clip(gesture.clip).timeline) : gesture.ticks;
    const busy = age < ticks;
    stance.age = busy ? age : (time - s.doingSince) * TICK_RATE;
    stance.progress = busy ? age / ticks : revive;
    pose(assets, s.figure, busy && gesture && 'clip' in gesture ? gesture : clip, s.x, s.y + FEET, stance);
    if (busy && gesture && 'motion' in gesture) gesture.motion(s.figure.body, stance);
  }
}

/** Dashing and lying on the ground leave no room for anything else, but for falling. */
const canGesture = (bearing: Bearing, deed: Deed): boolean =>
  bearing === 'down' ? deed === Deed.Fall : bearing !== 'dash' && deed !== Deed.Fall;
