import { ENEMIES } from '@ce/shared';
import { BURNING } from '../entities/enemies/common.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { Actors, showBar } from './actors.ts';
import { createStance, pose } from './clips.ts';
import type { Scene } from './layers.ts';
import { lerp, stateAt, type FrameData } from './moment.ts';

export class Enemies {
  private readonly actors: Actors;
  private readonly stance = createStance();
  private readonly doing = { state: '', age: 0 };
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.actors = new Actors(scene);
  }

  draw(f: FrameData): void {
    const { a, b, t } = f,
      { assets, lights, fx, time } = this.scene,
      { stance } = this;
    stance.time = time;
    for (const e of b.enemies.values()) {
      const o = a.enemies.get(e.id) ?? e;
      const x = lerp(o.x, e.x, t),
        y = lerp(o.y, e.y, t);
      const def = ENEMIES[e.kind],
        card = ENEMY_CARDS[e.kind],
        { state, age } = stateAt(f, e, this.doing);
      const s = this.actors.get(e.id);
      if (Math.abs(x - s.lastX) > 0.15) s.flip = x < s.lastX ? -1 : 1;
      s.lastX = x;

      const lift = def.flies ? 13 + Math.sin(time * 5 + e.id) * 2 : 0;
      stance.id = e.id;
      stance.flip = s.flip;
      stance.moving = o.x !== e.x || o.y !== e.y;
      stance.age = age;
      stance.left = Math.max(0, (def.states[state].ticks ?? 0) - age);
      pose(assets, s.body, card.clips[state], x, y + 5 - lift, stance);
      if (e.hurt) s.body.tint = card.hurt.tint;
      s.body.zIndex = y;
      s.shadow.position.set(x, y + 5);
      s.shadow.scale.set(def.radius / 9);
      showBar(s, x, y - s.body.height - lift + 1, e.hp, 0xe5483f, e.hp < 1);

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
    this.actors.sweep();
  }
}
