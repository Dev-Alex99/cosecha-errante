import { ENEMIES, TICK_RATE, type EnemyKind, type EnemyView } from '@ce/shared';
import { BURNING } from '../entities/enemies/common.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { Actors, showBar, type Actor } from './actors.ts';
import { createStance, playOnce, pose } from './clips.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import { arrived, lerp, stateAt, type FrameData } from './moment.ts';

/** From the centre of an enemy to its feet. */
const FEET = 5;

export class Enemies {
  private readonly actors: Actors;
  private readonly stance = createStance();
  private readonly doing = { state: '', age: 0 };
  private readonly found = { feet: { x: 0, y: 0 }, lift: 0, flip: 1 as 1 | -1 };
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.actors = new Actors(scene);
  }

  draw(f: FrameData): void {
    const { a, b } = f;
    this.stance.time = this.scene.time;
    for (const e of b.enemies.values()) this.drawOne(f, a.enemies.get(e.id) ?? e, e);
    // Whoever died between the two is still alive until its death is shown.
    if (!arrived(f)) for (const e of a.enemies.values()) if (!b.enemies.has(e.id)) this.drawOne(f, e, e);
    this.actors.sweep();
  }

  /** How the one of that kind that was nearest to a point was drawn last. The same object every time. */
  last(kind: EnemyKind, x: number, y: number): Enemies['found'] {
    const { found } = this;
    const actor = this.actors.nearest(kind, x, y);
    found.feet.x = actor?.x ?? x;
    found.feet.y = (actor?.y ?? y) + FEET;
    found.lift = actor?.lift ?? 0;
    found.flip = actor?.flip ?? 1;
    return found;
  }

  /** Between `o`, as it was in the first snapshot, and `e`, as it is in the second. */
  private drawOne(f: FrameData, o: EnemyView, e: EnemyView): void {
    const { assets, lights, fx, time } = this.scene,
      { stance } = this;
    const x = lerp(o.x, e.x, f.t),
      y = lerp(o.y, e.y, f.t);
    const def = ENEMIES[e.kind],
      card = ENEMY_CARDS[e.kind],
      { state, age } = stateAt(f, e, this.doing);
    const s = this.actors.get(e.id);
    if (Math.abs(x - s.x) > 0.15) s.flip = x < s.x ? -1 : 1;
    s.kind = e.kind;
    s.x = x;
    s.y = y;
    s.lift = def.flies ? 13 + Math.sin(time * 5 + e.id) * 2 : 0;

    stance.id = e.id;
    stance.flip = s.flip;
    // Of the one that is gone there is only one place: it goes on as it was.
    if (f.b.enemies.has(e.id)) s.moving = o.x !== e.x || o.y !== e.y;
    stance.moving = s.moving;
    stance.lift = s.lift;
    stance.age = age;
    stance.left = Math.max(0, (def.states[state].ticks ?? 0) - age);
    pose(assets, s.figure, card.clips[state], x, y + FEET, stance);
    s.figure.depth = y;
    this.drawHurt(s, e.hurt);
    s.shadow.visible = !s.figure.grounded;
    s.shadow.position.set(x, y + FEET);
    s.shadow.scale.set(def.radius / 9);
    showBar(s, x, y - s.figure.height - s.lift + 1, e.hp, 0xe5483f, e.hp < 1);

    const ring = card.rings?.[state];
    s.ring.visible = ring !== undefined;
    if (ring !== undefined) {
      s.ring.position.set(x, y);
      s.ring.scale.set(ring / 50);
      s.ring.tint = 0xff4030;
    }
    if (e.burning) {
      lights.add(x, y, BURNING);
      if (Math.random() < 0.25) fx.puff(x, y - 6, 0xffa030, 1, 16);
    } else if (card.light) lights.add(x, y, card.light);
  }

  /** Over whatever it is doing, so that a blow never hides that it is about to strike. */
  private drawHurt(s: Actor, hurt: boolean): void {
    const { assets, layers, time } = this.scene;
    const card = ENEMY_CARDS[s.kind as EnemyKind].hurt;
    if (hurt) s.figure.body.tint = card.tint;
    if (hurt && !s.hurt) s.hurtAt = time;
    s.hurt = hurt;
    // Most of the time nobody has just been hurt: nothing to draw, not even to hide.
    if (!card.clip || s.hurtAt === -Infinity) return;
    s.over ??= new Figure(layers, assets.sprite('px'));
    const ticks = (time - s.hurtAt) * TICK_RATE;
    if (!playOnce(s.over, assets.clip(card.clip), ticks, s.x, s.y + FEET, this.stance)) s.hurtAt = -Infinity;
    s.over.depth = s.y + 0.01;
  }
}
