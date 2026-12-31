import type { Container, Sprite } from 'pixi.js';
import { ARENA_RX, Leg, Phase, TICK_RATE, isLastNight, type Snapshot } from '@ce/shared';
import { isUnderShell } from '../art/land.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import { CARVED, CARVED_UP, CRAGS, GATE, GILT, PASS_CLIPS, SUNRISE } from '../entities/gate.ts';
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
  private petal = 0;
  /** Its drawings may come when the beast is already there, or never: then there are no rocks. */
  private dressed = false;
  /** Where the journey was in the last frame. */
  private leg: Leg | null = null;
  /** Seconds since the sun started to come up. */
  private light = 0;
  /** How much of its light was gone in the last frame. */
  private shut = 0;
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

  /**
   * `ahead`: how far the land still has to go until the beast is there. Less than 0 once it has left it behind. `light`:
   * seconds since the sun started to come up there, or 0 if it has not. `shut`: how much of it is gone again.
   */
  draw(dt: number, now: Snapshot | null, ahead: number, light: number, shut = 0): void {
    const { stance } = this,
      { lights, time } = this.scene;
    const near = now !== null && Math.abs(ahead) < SEEN - CRAGS[0][0];
    if (near && !this.dressed) this.dress();
    for (const { sprite, x } of this.rocks) {
      sprite.x = x + ahead;
      sprite.visible = near && this.dressed && Math.abs(sprite.x) < SEEN;
    }
    if (this.leg === Leg.Pass && now?.leg === Leg.LastNight) this.rumble();
    if (this.leg === Leg.LastNight && (now?.leg === Leg.Descent || now?.leg === Leg.Return) && light > 0 && light < 1)
      this.open(ahead);
    if (shut > 0 && this.shut === 0) this.rumble();
    this.shut = shut;
    this.light = light;
    this.leg = now?.leg ?? null;
    stance.time = time;
    this.drawGates(near, ahead, light);
    this.drawEyes(now !== null && now.phase === Phase.Playing && isLastNight(now.leg) && light === 0, ahead);
    const part = Math.min(1, Math.max(0, (light - SUNRISE.from) / SUNRISE.lasts));
    if (!near || part === 0) return;
    this.sun.radius = lerp(SUNRISE.radius[0], SUNRISE.radius[1], (this.calm ? 1 : part) * (1 - shut));
    const [from, lasts] = SUNRISE.fades,
      left = 1 - Math.max(0, light - from) / lasts;
    if (left > 0)
      lights.add(
        SUNRISE.at.x + ahead,
        SUNRISE.at.y,
        this.sun,
        1,
        Math.min(1, part * (this.calm ? 1 : 3), left) * (1 - shut),
      );
    if (!this.calm && light < SUNRISE.petalsUntil) this.throwPetals(dt);
  }

  /** The last night falls, and stones come down from the rocks that are next to the shell. */
  private rumble(): void {
    for (const [x, y] of CRAGS) if (Math.abs(x) < ARENA_RX + 120) this.scene.fx.puff(x, y - 40, DUST, 5, 34, 90);
  }

  /** The suns of the two pillars are lit: the way is free. */
  private open(ahead: number): void {
    for (const [x, y] of GATE) this.scene.fx.puff(x + ahead, y - CARVED_UP, GILT, 16, 70, -30);
  }

  /** The light of its dawn is still coming in. */
  get dawns(): boolean {
    return this.light > 0 && this.shut === 0 && this.light < SUNRISE.fades[0] + SUNRISE.fades[1];
  }

  private drawGates(near: boolean, ahead: number, light: number): void {
    const { assets, lights } = this.scene;
    if (!near) {
      for (const { figure } of this.gates) figure.hide();
      return;
    }
    const lit = light > SUNRISE.from,
      art = assets.clip(lit ? PASS_CLIPS.lit : PASS_CLIPS.gate);
    // It lights up once, and stays.
    const frame = lit
      ? Math.min(
          frameAt(art.timeline, (light - SUNRISE.from) * TICK_RATE),
          frameAt(art.timeline, lengthOf(art.timeline) - 1),
        )
      : 0;
    for (const { figure, x, y } of this.gates) {
      if (Math.abs(x + ahead) > SEEN) {
        figure.hide();
        continue;
      }
      figure.draw(art, frame, x + ahead, y, this.stance);
      // The rock is no longer seen then, and its sun must not shine through the shell.
      if (lit && !isUnderShell(x + ahead, y - CARVED_UP)) lights.add(x + ahead, y - CARVED_UP, CARVED);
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
