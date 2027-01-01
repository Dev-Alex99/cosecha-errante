import type { Sprite } from 'pixi.js';
import { Deed, Phase, TICK_RATE, type PlayerView } from '@ce/shared';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { framesOf, type Frame } from '../art/atlas.ts';
import type { Bearing } from '../entities/card.ts';
import { MARK, PLAYER_CARDS, PLAYER_HURT, RING, bearingOf, deedCard } from '../entities/player.ts';
import { Actors, showBar, showHurt, type Actor } from './actors.ts';
import { clipOf, createStance, pose, ticksInto, type Clip, type View } from './clips.ts';
import { INK_TINT } from './figure.ts';
import { addSprite, crisp, type Scene } from './layers.ts';
import type { Gear } from './gear.ts';
import type { Newcomers } from './newcomers.ts';
import type { Scenery } from './scenery.ts';
import { bodyAt, createBody, helpedBy, lerp, playerOf, type DeedNow, type FrameData } from './moment.ts';

/** From the centre of a player to their feet. */
export const FEET = 6;
/** Further down than anybody can stand. */
const OVER_ALL = 1e4;
/** How far over their centre their life is: over their head, and over the tallest of the hats of the group. */
const OVER_HEAD = 22,
  OVER_HAT = 35;
/** How far the arrow of the aim is from their chest, and how high that is. */
const AIM = 23,
  CHEST = 6;
/** How much of where they aim must go to a side to see them from it, and what it takes to change that. */
const SIDEWAYS = 0.55,
  STICKY = 0.08;
/** Pixels in a frame that are a movement and not a rounding. */
const STEP = 0.05;

/** Which side of them is seen when they look that way. Almost at the limit, it stays as it was. */
export function viewOf(dx: number, dy: number, before: View): View {
  const across = Math.abs(dx) / (Math.hypot(dx, dy) || 1);
  if (across > SIDEWAYS + (before === 'side' ? -STICKY : STICKY)) return 'side';
  return dy < 0 ? 'back' : 'front';
}

export class Players {
  private readonly actors: Actors;
  private readonly arrow: Sprite;
  /** Under the arrow, in ink, where the floor is as light as it is. */
  private readonly shade: Sprite;
  private readonly stance = createStance();
  private readonly body = createBody();
  /** Until their code arrives, everybody is in their place as soon as they come in. */
  newcomers: Newcomers | null = null;
  /** What some upgrades put on whoever has them. Null until its part of the code arrives. */
  gear: Gear | null = null;
  /** The shape of each one, on their hat and on the ground. */
  private readonly marks: readonly Frame[];
  private readonly rings: readonly Frame[];
  private readonly scene: Scene;
  private readonly scenery: Pick<Scenery, 'cardAt'>;

  constructor(scene: Scene, scenery: Pick<Scenery, 'cardAt'>) {
    this.scene = scene;
    this.scenery = scenery;
    this.actors = new Actors(scene);
    this.marks = framesOf(scene.assets, MARK, 'body');
    this.rings = framesOf(scene.assets, RING, 'ground');
    this.shade = addSprite(scene.layers.shots, scene.assets.sprite('arrow'));
    this.arrow = addSprite(scene.layers.shots, scene.assets.sprite('arrow'));
    this.shade.tint = INK_TINT;
    this.shade.visible = this.arrow.visible = false;
  }

  draw(f: FrameData): void {
    const { a, b, t, me, x, y, aim } = f,
      waits = b.phase === Phase.Lobby;
    if (waits) this.newcomers?.look(b.players, me, this.scene.time);
    for (const p of b.players) {
      const o = playerOf(a, p.id) ?? p;
      if (p.id === me) this.drawOne(f, p, x, y, aim);
      else this.drawOne(f, p, lerp(o.x, p.x, t), lerp(o.y, p.y, t), p.aim);
    }
    this.actors.sweep();
    this.gear?.sweep(b.players);

    const mine = playerOf(b, me);
    this.arrow.visible = !!mine && !mine.downed && !waits;
    this.arrow.position.set(x + Math.cos(aim) * AIM, y - CHEST + Math.sin(aim) * AIM);
    this.arrow.rotation = this.shade.rotation = aim;
    this.shade.alpha = this.scenery.cardAt(x)?.bright ? 1 - this.scene.lights.dark : 0;
    this.shade.visible = this.arrow.visible && this.shade.alpha > 0;
    this.shade.position.set(this.arrow.x + 1, this.arrow.y + 1);
  }

  /** A blow reached that player. */
  struck(id: number): void {
    this.actors.get(id).hurtAt = this.scene.time;
  }

  private drawOne(f: FrameData, p: PlayerView, place: number, y: number, looks: number): void {
    const { lights, fx, time, frame, calm } = this.scene;
    const left = (f.b.phase === Phase.Lobby && !calm && this.newcomers?.left(p.id, place, time)) || 0,
      x = place + left,
      aim = left > 0 ? Math.PI : looks;
    const { stance } = this;
    const card = PLAYER_CARDS[p.id];
    const body = bodyAt(f, p, this.body);
    if (left > 0) body.moving = true;
    const bearing = bearingOf(body, helpedBy(f, p, x, y) !== undefined, f.b.phase);
    const s = this.actors.get(p.id);
    // Who dashes looks where they go. The rest look where they aim.
    let dx = Math.cos(aim),
      dy = Math.sin(aim);
    if (bearing === 'dash') {
      dx = x - s.x;
      dy = y - s.y;
    }
    if (Math.hypot(dx, dy) > STEP && Math.hypot(dx, dy) < 100) {
      s.view = viewOf(dx, dy, s.view);
      if (Math.abs(dx) > STEP) s.flip = dx < 0 ? -1 : 1;
    }
    s.x = x;
    s.y = y;
    if (s.doing !== bearing) {
      s.doing = bearing;
      s.doingSince = time;
    }
    stance.time = time;
    stance.id = p.id;
    stance.flip = s.flip;
    stance.view = s.view;
    stance.moving = body.moving;
    stance.color = card.color;
    stance.mark = this.marks[p.id]?.texture ?? null;
    stance.feet = FEET;
    // The night darkens the floor, and leaves their edge alone.
    stance.outline = body.downed ? 1 : this.scenery.cardAt(x)?.bright ? 1 - lights.dark : 0;
    this.drawBody(s, card.clips[bearing], bearing, body.deed);
    // Whoever has fallen is looked for, by themselves and by the rest: nobody covers them.
    s.figure.depth = body.downed ? OVER_ALL : y;
    showHurt(this.scene, s, PLAYER_HURT.clip, stance);
    const dashing = body.dashT > 0;
    const blinks = p.invuln && !dashing && !body.downed && Math.sin(time * 40) > 0,
      alpha = body.absent ? 0.35 : blinks ? 0.45 : 1;
    s.figure.alpha = alpha;
    this.gear?.draw(p.id, s.figure, x, y + FEET, stance, alpha, body.downed, body.load);
    crisp(s.ring).visible = true;
    s.ring.position.set(x, y + 5);
    s.ring.alpha = 1;
    const ring = body.downed ? null : this.rings[p.id];
    s.ring.texture = ring ? ring.texture : this.scene.assets.sprite('ring');
    if (ring) s.ring.scale.set(1);
    else s.ring.scale.set(0.32 + p.revive * 0.2, 0.16 + p.revive * 0.1);
    s.ring.tint = ring ? card.color : 0xffffff;
    // Where the floor is as light as they are, the one of the colour goes over another of ink.
    s.edge.visible = stance.outline > 0 && ring !== null;
    if (s.edge.visible) {
      crisp(s.edge).texture = s.ring.texture;
      s.edge.position.copyFrom(s.ring.position);
      s.edge.tint = card.color;
      s.ring.y += 1;
      s.ring.tint = INK_TINT;
      s.ring.alpha = stance.outline;
    }
    const top = this.gear?.hasHat(p.id) ? OVER_HAT : OVER_HEAD;
    showBar(s, x, y - top, p.hp / 100, 0x7cc254, p.hp < 100 && !body.downed);
    if (dashing && frame % 2 === 0) fx.puff(x, y + 4, 0xe8dcc0, 1, 8);
    lights.add(x, y, card.light);
  }

  /** What they go on doing, and over it what they have just done. */
  private drawBody(s: Actor, clip: Clip, bearing: Bearing, { deed, crop, age }: DeedNow): void {
    const { assets, time } = this.scene;
    const { stance } = this;
    const gesture = canGesture(bearing, deed) ? deedCard(deed, crop)?.gesture : undefined;
    const busy = gesture && age < lengthOf(assets.clip(clipOf(gesture, stance)).timeline);
    stance.age = busy ? age : (time - s.doingSince) * TICK_RATE;
    pose(assets, s.figure, busy ? gesture : clip, s.x, s.y + FEET, stance);
    // Their hands are busy, but their legs still walk.
    if (busy && bearing === 'walk') {
      const art = assets.clip(clipOf(clip, stance));
      s.figure.step(
        art.layers.legs?.[frameAt(art.timeline, ticksInto(clip, art, stance))] ?? null,
        s.x,
        s.y + FEET,
        stance,
      );
    }
  }
}

/** Dashing and lying on the ground leave no room for anything else, but for falling. */
const canGesture = (bearing: Bearing, deed: Deed): boolean =>
  bearing === 'down' ? deed === Deed.Fall : bearing !== 'dash' && deed !== Deed.Fall;
