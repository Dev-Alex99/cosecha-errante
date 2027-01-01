import { ENEMIES, TICK_RATE, layersLeft, layersOf, type EnemyKind, type EnemyView } from '@ce/shared';
import type { ClipArt } from '../art/atlas.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import type * as CraftsPart from '../parts/crafts.ts';
import { laneOf, victimOf } from '../entities/victim.ts';
import { Actors, showAlarm, showBar, showHole, showHurt, showWarning, type Actor } from './actors.ts';
import type { Bosses } from './boss.ts';
import { createStance, pose } from './clips.ts';
import type { Brambles } from './brambles.ts';
import { Figure } from './figure.ts';
import type { Scene } from './layers.ts';
import { arrived, lerp, present, stateAt, type FrameData } from './moment.ts';
import type { Weeping } from './weeping.ts';

/** From the centre of an enemy to its feet, if its card does not say more. */
const FEET = 5;
const feetOf = (kind: EnemyKind): number => ENEMY_CARDS[kind].feet ?? FEET;
/** Nobody walks nor is pushed this far between two snapshots: whoever does has gone and come back somewhere else. */
const JUMP = 90;

export class Enemies {
  private readonly actors: Actors;
  private readonly stance = createStance();
  private readonly doing = { state: '', age: 0 };
  private readonly found = { feet: { x: 0, y: 0 }, lift: 0, flip: 1 as 1 | -1 };
  /** Null until its part of the code arrives. */
  bosses: Bosses | null = null;
  /** Of whoever wakes up from a plant that grew wild. The same as below. */
  brambles: Brambles | null = null;
  /** The same, of the workshop. */
  slowFire: typeof CraftsPart.slowFire | null = null;
  /** The same, and it only comes if somebody carries onions. */
  weeping: Weeping | null = null;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.actors = new Actors(scene);
  }

  draw(f: FrameData): void {
    const { a, b } = f;
    this.stance.time = this.scene.time;
    for (const e of b.enemies.values()) {
      const before = a.enemies.get(e.id);
      if (present(f, before)) this.drawOne(f, before ?? e, e);
    }
    // Whoever died between the two is still alive until its death is shown.
    if (!arrived(f)) for (const e of a.enemies.values()) if (!b.enemies.has(e.id)) this.drawOne(f, e, e);
    this.bosses?.step();
    this.actors.sweep();
  }

  /** How the one of that kind that was nearest to a point was drawn last. The same object every time. */
  last(kind: EnemyKind, x: number, y: number): Enemies['found'] {
    const { found } = this;
    const actor = this.actors.nearest(kind, x, y);
    found.feet.x = actor?.x ?? x;
    found.feet.y = (actor?.y ?? y) + feetOf(kind);
    found.lift = actor?.lift ?? 0;
    found.flip = actor?.flip ?? 1;
    return found;
  }

  born(id: number): void {
    this.actors.get(id).bornAt = this.scene.time;
  }

  /** A blow landed there on one of that kind. */
  struck(kind: EnemyKind, x: number, y: number): void {
    const actor = this.actors.nearest(kind, x, y);
    if (!actor) return;
    actor.hurtAt = this.scene.time;
    this.weeping?.struck(actor);
  }

  /** Between `o`, as it was in the first snapshot, and `e`, as it is in the second. */
  private drawOne(f: FrameData, o: EnemyView, e: EnemyView): void {
    const { assets, lights, time } = this.scene,
      { stance } = this;
    const def = ENEMIES[e.kind],
      card = ENEMY_CARDS[e.kind],
      { state, age } = stateAt(f, e, this.doing);
    const jumps = Math.abs(e.x - o.x) + Math.abs(e.y - o.y) > JUMP,
      t = jumps ? (state === e.state ? 1 : 0) : f.t;
    let x = lerp(o.x, e.x, t);
    const y = lerp(o.y, e.y, t),
      feet = feetOf(e.kind);
    const s = this.actors.get(e.id);
    s.flip = this.sideOf(f, e, s, state, x);
    s.kind = e.kind;
    s.x = x;
    s.y = y;
    s.lift = def.flies ? 13 + Math.sin(time * 5 + e.id) * 2 : 0;

    // Not even a sum without it: each number that changes leaves garbage, once for each enemy.
    if (this.weeping) {
      this.weeping.look(f, e, s);
      x += this.weeping.shaking(s);
      stance.time = time - this.weeping.lagOf(s);
    }
    stance.id = e.id;
    stance.flip = s.flip;
    // Of the one that is gone there is only one place: it goes on as it was.
    if (f.b.enemies.has(e.id)) s.moving = o.x !== e.x || o.y !== e.y;
    stance.moving = s.moving;
    stance.lift = s.lift;
    stance.age = age;
    stance.left = Math.max(0, (def.states[state].ticks ?? 0) - age);
    stance.feet = feet;
    const birth = this.birthOf(s, e.kind, state);
    if (birth) s.figure.draw(birth, frameAt(birth.timeline, this.sinceBirth(s)), x, y + feet, stance);
    else {
      const less = card.bare ? layersOf(def) - layersLeft(def, e.hp) : 0;
      pose(assets, s.figure, (card.bare?.[less - 1] ?? card.clips)[state], x, y + feet, stance);
    }
    s.figure.depth = y;
    if (e.hurt) s.figure.tint(card.hurt.tint);
    showHurt(this.scene, s, card.hurt.clip, stance);
    if (def.family === 'boss' && this.bosses) this.bosses.draw(f, s, e, state, x, y, stance);
    else if (e.hp < 1) showBar(s, x, y - s.figure.height - s.lift + 1, e.hp, 0xe5483f, true);
    else s.bar.visible = false;

    // Almost nobody is about to hit, and to be told where they are leaves garbage for each one.
    const ring = card.rings?.[state];
    if (ring !== undefined || s.ring.visible) showWarning(s, x, y, typeof ring === 'object' ? ring[1] : ring);
    if (ring !== undefined || s.hole) showHole(this.scene, s, x, y, typeof ring === 'object' ? ring[0] : undefined);
    if (card.alarms?.[state]) showAlarm(s, x, y, def.radius, time);
    // Asked before the dice: the rest of the particles do not change because of it.
    const goesOn = card.goesOn?.[state];
    if (goesOn && Math.random() < 0.25) goesOn(this.scene.fx, x, y, 0);
    this.drawFire(s, e);
    this.weeping?.draw(s, stance);
    if (e.thorns) this.brambles?.wear(s, e.kind, x, y + feet, stance);
    if (!e.burning && card.light) lights.add(x, y, card.light);
  }

  /** Where it looks: at whoever it is about to hit, and otherwise to where it walks. A blow does not turn halfway. */
  private sideOf(f: FrameData, e: EnemyView, s: Actor, state: string, x: number): 1 | -1 {
    const { clips, threatens } = ENEMY_CARDS[e.kind],
      { pace } = clips[state];
    if (pace === 'fromBlow') return s.flip;
    let ahead = x - s.x,
      least = 0.15;
    // The heart is in the middle: it is what they go for if it is not a player, and when they have just come.
    const end = laneOf(e, state, f.b);
    if (end) ahead = end.x - x;
    else if (pace === 'toBlow' || threatens[state] !== undefined) {
      ahead = (victimOf(e, state, f.b, f.leads)?.x ?? 0) - x;
      least = 1;
    } else if (s.kind < 0 || Math.abs(ahead) > JUMP) ahead = -x;
    return Math.abs(ahead) <= least ? s.flip : ahead < 0 ? -1 : 1;
  }

  /** Its first moments, or null once they are over or if it already does something else. */
  private birthOf(s: Actor, kind: EnemyKind, state: string): ClipArt | null {
    const { clip } = ENEMY_CARDS[kind].birth;
    if (!clip || s.bornAt === -Infinity) return null;
    const art = this.scene.assets.clip(clip);
    const over = this.sinceBirth(s) >= lengthOf(art.timeline) || state !== Object.keys(ENEMIES[kind].states)[0];
    if (over) s.bornAt = -Infinity;
    return over ? null : art;
  }
  private sinceBirth(s: Actor): number {
    return (this.scene.time - s.bornAt) * TICK_RATE;
  }

  private drawFire(s: Actor, { kind, burning, embers, fades }: EnemyView): void {
    const { assets, layers, lights, fx, time } = this.scene;
    if (!fades) s.fadesAt = null;
    if (!burning) {
      s.fire?.hide();
      return;
    }
    const { radius, family } = ENEMIES[kind],
      own = ENEMY_CARDS[kind].burning,
      slow = embers ? this.slowFire : null,
      { show, light } = slow ?? own;
    if (fades) s.fadesAt ??= time;
    const since = s.fadesAt === null ? null : time - s.fadesAt;
    lights.add(s.x, s.y, light, slow?.sizeOf(time + s.id, since));
    if (Math.random() < 0.25) show?.(fx, s.x, s.y, 0);
    // A boss is too big for the one that goes on anybody else.
    const clip = slow && family !== 'boss' ? slow.clipOf(radius, fades) : own.clip;
    if (!clip) return;
    s.fire ??= new Figure(layers, assets.sprite('px'));
    const art = assets.clip(clip),
      ticks = (since ?? time) * TICK_RATE + (since === null ? s.id : 0);
    s.fire.draw(art, frameAt(art.timeline, ticks), s.x, s.y + this.stance.feet, this.stance);
    s.fire.depth = s.y + 0.01;
  }
}
