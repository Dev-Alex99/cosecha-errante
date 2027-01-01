import { Crop, Deed, type PlayerView } from '@ce/shared';
import { CROP_CARDS } from '../entities/index.ts';
import { play } from '../sound/audio.ts';
import { createStance, play as loop, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import type { Scene } from './layers.ts';
import type { Light } from './lights.ts';
import { bodyAt, createBody, lerp, playerOf, type FrameData } from './moment.ts';
import { FEET } from './players.ts';

// What is seen of whoever eats out of the store: see `Meal`. What they did, for a moment, and then what it did to them,
// for as long as it lasts.

const MOUTH_UP = 13;
/** Ticks after which a bite is no news: whoever comes in sees what the others are doing since before. */
const NEW = 6;
/** Behind whoever runs: seconds from one spark to the next. */
const SPARK = 0.045,
  HOT = [0xffb046, 0xf0702f, 0xffe98a] as const;
const RUNNING: Light = { radius: 34, color: 0xff9a50, night: 0.3, halo: 0.2, up: 2 };
/** What guards them goes around them, at the height of the belt: seconds for each turn. */
const RIND = { x: 17, y: 6, up: 5, every: 1.9 } as const,
  GUARDS = loop('rind.guards');

class Eater {
  /** Ticks since their last bite, while they are still at it. */
  since = Infinity;
  guarded = false;
  spark = 0;
  readonly rind: Figure;
  constructor(scene: Scene) {
    this.rind = new Figure(scene.layers, scene.assets.sprite('px'));
  }
}

/** When the blow that she was guarded from comes. */
export const RIND_BREAKS = 'guardBreaks';

/** It comes in its own part of the code. */
export class Meals {
  private readonly eaters: Eater[] = [];
  private readonly body = createBody();
  private readonly stance = createStance();
  private readonly scene: Scene;
  private last = 0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  draw(f: FrameData): void {
    const { b, me } = f,
      { time } = this.scene,
      dt = time - this.last;
    this.last = time;
    for (let i = 0; i < this.eaters.length; i++) if (this.eaters[i] && !playerOf(b, i)) this.eaters[i].rind.hide();
    for (const p of b.players) {
      const o = playerOf(f.a, p.id) ?? p,
        x = p.id === me ? f.x : lerp(o.x, p.x, f.t),
        y = p.id === me ? f.y : lerp(o.y, p.y, f.t);
      this.one(f, p, x, y, dt);
    }
  }

  private one(f: FrameData, p: PlayerView, x: number, y: number, dt: number): void {
    const { deed, moving, downed, absent } = bodyAt(f, p, this.body),
      isEating = deed.deed === Deed.Eat;
    // Most players never eat.
    if (!isEating && !p.guarded && p.run === 0 && !this.eaters[p.id]) return;
    const one = (this.eaters[p.id] ??= new Eater(this.scene)),
      { fx, lights, assets, calm, time } = this.scene;
    // Of this player nobody knows yet when the server will say that they started: with another bite it starts again.
    if (isEating && deed.age < one.since && deed.age < NEW)
      fx.puff(x, y - MOUTH_UP, CROP_CARDS[deed.crop].eaten.crumbs, 7, 34, 170);
    one.since = isEating ? deed.age : Infinity;
    if (p.run > 0 && !downed && !absent) {
      lights.add(x, y, RUNNING);
      one.spark += moving ? dt : 0;
      if (one.spark > SPARK) {
        one.spark = 0;
        const tint = HOT[Math.floor(rnd(0, HOT.length))];
        fx.add('px', x + rnd(-4, 4), y - rnd(0, 4), { vy: -22, tint, life: rnd(0.25, 0.5), from: 1, to: 0.2 });
      }
    }
    const isGuarded = p.guarded && !downed && !absent;
    if (one.guarded && !isGuarded && !downed && !absent) {
      fx.puff(x, y - MOUTH_UP, CROP_CARDS[Crop.Pumpkin].eaten.crumbs, 16, 62, 190);
      play(RIND_BREAKS, { x, y });
    }
    one.guarded = isGuarded;
    if (!isGuarded) return one.rind.hide();
    const turn = calm ? 0.6 : (time / RIND.every) * Math.PI * 2,
      dy = Math.sin(turn) * RIND.y;
    this.stance.time = time;
    pose(assets, one.rind, GUARDS, x + Math.cos(turn) * RIND.x, y + dy - RIND.up, this.stance);
    one.rind.depth = y + FEET + dy;
  }
}
