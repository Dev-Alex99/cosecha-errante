import type { Container, Sprite } from 'pixi.js';
import { ARENA_RX, Leg, Phase, TICK_RATE, type Snapshot } from '@ce/shared';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { CARVED, CARVED_UP, CRAGS, GATE, PASS_CLIPS, SUNRISE } from '../entities/gate.ts';
import { DUST } from '../entities/pass.ts';
import { createStance, pose } from './clips.ts';
import { Figure } from './figure.ts';
import { rnd } from './fx.ts';
import { addSprite, crisp, show, type Scene } from './layers.ts';
import { lerp } from './moment.ts';

/** Further than this from the middle, a rock is not on any screen. */
const SEEN = 620;
/** Pairs of eyes, on the rocks that are next to the shell. */
const WATCHED = CRAGS.flatMap(([x, y], i) => (Math.abs(x) < 480 ? [{ x, y, id: i * 7 }] : []));

/** The mountains where the journey ends. They come with the land, and go with it when the beast crosses them. */
export class Pass {
  private readonly rocks: { sprite: Sprite; x: number }[];
  private readonly gates: { figure: Figure; x: number; y: number }[];
  private readonly eyes: Figure[];
  private readonly sun = { ...SUNRISE.light, radius: 0 };
  private readonly stance = createStance();
  /** Seconds since the sun started to come up. 0 if it has not. */
  private risen = 0;
  private petal = 0;
  /** Its drawings may come when the beast is already there, or never: then there are no rocks. */
  private dressed = false;
  /** Where the journey was in the last frame. */
  private leg: Leg | null = null;
  private readonly scene: Scene;
  /** For whoever asked for less motion: the light of the dawn appears where it is, and no petals fly. */
  private readonly calm: boolean;

  /** In `land`: over the land, and under the beast. */
  constructor(scene: Scene, land: Container, calm: boolean) {
    this.scene = scene;
    this.calm = calm;
    const { assets, layers } = scene;
    const nothing = assets.sprite('px');
    const all = CRAGS.map(([x, y]) => ({ x, y, sprite: crisp(addSprite(land, nothing)) }));
    for (const { sprite, y } of all) {
      sprite.y = y;
      sprite.visible = false;
    }
    this.rocks = all;
    this.gates = GATE.map(([x, y]) => ({ x, y, figure: new Figure(layers, nothing, land) }));
    this.eyes = WATCHED.map(() => new Figure(layers, nothing));
  }

  /** Those that are lower cover those that are higher, which is the order of the layer: each one is given its rock once. */
  private dress(): void {
    const kinds = this.scene.assets.clip(PASS_CLIPS.crag).layers.body;
    if (!kinds) return;
    this.rocks.forEach(({ sprite }, i) => show(sprite, kinds[CRAGS[i][2] % kinds.length]));
    this.dressed = true;
  }

  /** `ahead`: how far the land still has to go until the beast is there. Less than 0 once it has left it behind. */
  draw(dt: number, now: Snapshot | null, ahead: number): void {
    const { stance } = this,
      { lights, time } = this.scene;
    const near = now !== null && Math.abs(ahead) < SEEN - CRAGS[0][0];
    if (near && !this.dressed) this.dress();
    for (const { sprite, x } of this.rocks) {
      sprite.x = x + ahead;
      sprite.visible = near && this.dressed && Math.abs(sprite.x) < SEEN;
    }
    if (this.leg === Leg.Pass && now?.leg === Leg.LastNight) this.rumble();
    this.leg = now?.leg ?? null;
    const won = now?.phase === Phase.Won;
    this.risen = won ? this.risen + dt : 0;
    stance.time = time;
    this.drawGates(near, ahead);
    this.drawEyes(now !== null && now.phase === Phase.Playing && now.leg === Leg.LastNight, ahead);
    if (!won) return;
    const part = Math.min(1, Math.max(0, (this.risen - SUNRISE.from) / SUNRISE.lasts));
    if (part === 0) return;
    this.sun.radius = lerp(SUNRISE.radius[0], SUNRISE.radius[1], this.calm ? 1 : part);
    const [from, lasts] = SUNRISE.fades,
      left = 1 - Math.max(0, this.risen - from) / lasts;
    if (left > 0)
      lights.add(SUNRISE.at.x + ahead, SUNRISE.at.y, this.sun, 1, Math.min(1, part * (this.calm ? 1 : 3), left));
    if (!this.calm) this.throwPetals(dt);
  }

  /** The last night falls, and stones come down from the rocks that are next to the shell. */
  private rumble(): void {
    for (const [x, y] of CRAGS) if (Math.abs(x) < ARENA_RX + 120) this.scene.fx.puff(x, y - 40, DUST, 5, 34, 90);
  }

  private drawGates(near: boolean, ahead: number): void {
    const { assets, lights } = this.scene;
    if (!near) {
      for (const { figure } of this.gates) figure.hide();
      return;
    }
    const lit = this.risen > SUNRISE.from,
      art = assets.clip(lit ? PASS_CLIPS.lit : PASS_CLIPS.gate);
    // It lights up once, and stays.
    const frame = lit
      ? Math.min(
          frameAt(art.timeline, (this.risen - SUNRISE.from) * TICK_RATE),
          frameAt(art.timeline, lengthOf(art.timeline) - 1),
        )
      : 0;
    for (const { figure, x, y } of this.gates) {
      if (Math.abs(x + ahead) > SEEN) {
        figure.hide();
        continue;
      }
      figure.draw(art, frame, x + ahead, y, this.stance);
      if (lit) lights.add(x + ahead, y - CARVED_UP, CARVED);
    }
  }

  private drawEyes(watch: boolean, ahead: number): void {
    const { assets } = this.scene;
    for (let i = 0; i < this.eyes.length; i++) {
      if (!watch) {
        this.eyes[i].hide();
        continue;
      }
      const { x, y, id } = WATCHED[i];
      this.stance.id = id;
      pose(assets, this.eyes[i], PASS_CLIPS.eyes, x + ahead, y, this.stance);
      this.eyes[i].depth = y;
    }
  }

  /** The wind that comes in with the light carries them over the whole shell. */
  private throwPetals(dt: number): void {
    const { fx } = this.scene;
    if (this.risen > SUNRISE.petalsUntil) return;
    for (this.petal -= dt; this.petal <= 0; this.petal += SUNRISE.petals)
      fx.add('px', rnd(-200, 460), rnd(-190, 190), {
        vx: rnd(-120, -60),
        vy: rnd(-14, 22),
        life: rnd(0.9, 1.7),
        tint: SUNRISE.tints[Math.floor(rnd(0, SUNRISE.tints.length))],
        from: rnd(0.8, 1.4),
        to: 0.7,
      });
  }
}
