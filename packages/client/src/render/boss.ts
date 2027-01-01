import type { Sprite } from 'pixi.js';
import { ENEMIES, EnemyKind, TICK_RATE, type EnemyView } from '@ce/shared';
import type { EnemyCard, Treads, Vigour } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { laneOf } from '../entities/victim.ts';
import { play } from '../sound/audio.ts';
import type { Reign } from '../reign.ts';
import type { Actor } from './actors.ts';
import { loopTicks, type Stance } from './clips.ts';
import type { Farewell } from './farewell.ts';
import type { Lane } from './lane.ts';
import { addSprite, type Scene } from './layers.ts';
import { lerp, type FrameData } from './moment.ts';
import type { OneShots } from './one-shots.ts';

const BAR = 72;
/** From its head to its health. */
const OVER = 9;
/** How much is seen of it while somebody of the team is behind, and how long it takes to change, in seconds. */
const THROUGH = { alpha: 0.5, seconds: 0.2 } as const;
/** How long everybody looks at the one that has just fallen, in seconds: then the sun comes up. */
export const LOOKS_AT_HER = 2.7;
/** From its feet up to what goes in the middle of the screen: what the banner says goes over its head. */
const LOOKS_OVER = 79;

/** Ticks between two beats of whoever is at ease, and of whoever is about to hit. */
const BEATS = { calm: 40, strained: 7 } as const;
/** How many times per second it goes to the other side when it trembles. */
const TREMBLES = 18;
/** How many pixels it shrinks under its own blow until it lands, and how much it grows when it takes a breath. */
const CROUCHES = 6,
  BREATH = 1.5;
/** Pixels taller in each tick since its blow landed: it sinks, comes back too far and settles. */
const REBOUND = [-9, -8, -5, -1, 3, 4, 3, 1, -1, -2, -1] as const;
/** How strained it is at least once the night should be over, and how much what shines on it goes down then. */
const RAGES = { strain: 0.6, dims: 115 } as const;
/** How many times it lets go of something in each tick, at ease and strained. */
const SHEDS = { calm: 0.12, strained: 0.6 } as const;

/** What it is about to get back is all there at that part of the wait, and changes colour that many times per second. */
const COMES = { whole: 0.7, beats: 8 } as const;

interface Kept {
  /** Heavy steps it has taken, counted from any moment. */
  treads: number;
  /** Turns of its heart, which never go back when it goes faster. */
  beats: number;
  /** How much of it is seen, from 0 to 1, and when that was. */
  alpha: number;
  at: number;
  /** What it was doing, and how many ticks into it. */
  state: string;
  age: number;
}

type Moments = NonNullable<EnemyCard['moments']>;

/** What only somebody that big has. It arrives apart (parts/boss.ts): until then, a boss is one more enemy. */
export class Bosses {
  private readonly kept = new WeakMap<Actor, Kept>();
  private readonly fell = { x: 0, y: 0, at: -Infinity };
  /** What stays on the ground where it has been. */
  lying: Pick<OneShots, 'add'> | null = null;
  /** What only the Queen has. Null until their code arrives (parts/fury.ts): until then a mark says where she goes. */
  private lane: Lane | null = null;
  private farewell: Farewell | null = null;
  private drawnAt = 0;
  /** After its health, what it is about to get back, and whether somebody is about to. */
  private coming: Sprite | null = null;
  private comes = false;
  /** Whose life is already seen over everything else: see reign.ts. */
  reign: Pick<Reign, 'id'> | null = null;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.drawnAt = scene.time;
  }

  addFury(lane: Lane, farewell: Farewell): void {
    this.lane = lane;
    this.farewell = farewell;
  }

  /** Once in every frame, after all of them. */
  step(): void {
    const { time, calm } = this.scene,
      dt = time - this.drawnAt;
    this.drawnAt = time;
    this.lane?.draw(dt, time, calm);
    this.farewell?.step(dt);
    if (this.coming) this.coming.visible = this.comes;
    this.comes = false;
  }

  /** Once its figure has been drawn there. */
  draw(f: FrameData, s: Actor, e: EnemyView, state: string, x: number, y: number, stance: Stance): void {
    const { time } = this.scene,
      { kind, hp } = e,
      def = ENEMIES[kind],
      { feet = 0, treads, vigour, clips, moments, lanes, regains } = ENEMY_CARDS[kind];
    let kept = this.kept.get(s);
    if (!kept) this.kept.set(s, (kept = { treads: 0, beats: 0, alpha: 1, at: time, state: '', age: 0 }));
    const tall = ('tall' in def && def.tall) || 0;
    let covers = false;
    for (const p of f.b.players) {
      const me = p.id === f.me,
        ahead = y - (me ? f.y : p.y);
      covers ||= !p.absent && Math.abs((me ? f.x : p.x) - x) < def.radius + 14 && ahead > 0 && ahead < feet + tall;
    }
    this.fade(s, kept, covers);
    const isCrowned = e.id === this.reign?.id;
    this.showHealth(s, x, y + feet - s.figure.height - OVER, hp, !isCrowned && !def.states[state].untouchable);
    const gains = isCrowned ? 0 : Math.min(1 - hp, regains?.[state] ?? 0);
    if (gains > 0) this.showComing(s, hp, gains, stance.age / Math.max(1, stance.age + stance.left));
    if (vigour) this.stir(s, kept, vigour, clips[state].pace, state, stance, f.b.clock === 1);
    for (const one of treads ?? []) if (one.states.includes(state)) this.tread(s, kept, one, state, feet);
    if (moments) this.happen(kept, moments, state, stance.age, x, y);
    const wide = lanes?.[state],
      end = wide === undefined ? null : laneOf(e, state, f.b);
    if (wide !== undefined && end) this.lane?.tell(x, y, end, wide, stance.age / Math.max(1, stance.age + stance.left));
    kept.at = time;
    kept.state = state;
    kept.age = stance.age;
  }

  /** What happens once in the middle of a state. Whoever comes in later than that has missed it. */
  private happen(kept: Kept, moments: Moments, state: string, age: number, x: number, y: number): void {
    const one = moments[state];
    if (!one || kept.state === '') return;
    if (age >= one.at && (kept.state !== state || kept.age < one.at)) one.show(this.scene.fx, x, y, 0);
  }

  /** It is never still: it breathes, its light beats, and before a blow it gathers itself until it lands. */
  private stir(
    s: Actor,
    kept: Kept,
    vigour: Vigour,
    pace: string,
    state: string,
    { age, left }: Stance,
    rages: boolean,
  ): void {
    const { time, calm, fx, lights } = this.scene,
      { dims, keeps = 0, gathers, strains, lands, sheds } = vigour;
    const warns = pace === 'toBlow',
      gathered = warns ? age / Math.max(1, age + left) : (strains[state] ?? 0),
      strain = rages ? Math.max(RAGES.strain, gathered) : gathered;
    const ticks = Math.min(3, (time - kept.at) * TICK_RATE);
    kept.beats += ticks / lerp(BEATS.calm, BEATS.strained, strain);
    const swell = Math.sin(kept.beats * Math.PI * 2);
    const bounce = pace === 'fromBlow' || lands[state] ? (REBOUND[Math.floor(age)] ?? 0) : 0;
    const taller = bounce || (warns ? -CROUCHES * gathered ** 2 : swell * BREATH);
    const low = Math.round(255 - (rages ? RAGES.dims : dims) * (1 - swell) * (1 - strain * 0.5));
    const side = Math.floor(time * TREMBLES) % 2 ? 1 : -1;
    // Until it is halfway, less than a pixel: nothing.
    const shakes = calm ? 0 : side * Math.max(0, Math.ceil(strain * 1.8 - 0.8));
    s.figure.strain(shakes, Math.round(taller), keeps | (low * 0x010101));
    if (strain > 0) lights.add(s.x, s.y, gathers, 0.6 + strain * 0.4, strain);
    if (Math.random() < ticks * lerp(SHEDS.calm, SHEDS.strained, strain)) sheds(fx, s.x, s.y, strain);
  }

  /** Nobody loses sight of anybody of the team, even behind the biggest one. */
  private fade(s: Actor, kept: Kept, covers: boolean): void {
    const { alpha, seconds } = THROUGH;
    const by = Math.min(1, (this.scene.time - kept.at) / seconds) * (1 - alpha);
    kept.alpha = covers ? Math.max(alpha, kept.alpha - by) : Math.min(1, kept.alpha + by);
    s.figure.alpha = kept.alpha;
  }

  /** There while something can hurt it, and long enough to see that it gains life. */
  private showHealth(s: Actor, x: number, y: number, health: number, seen: boolean): void {
    const { assets, layers } = this.scene,
      { bar } = s;
    if (!s.frame) {
      s.frame = addSprite(layers.fx, assets.sprite('px'), 0, 0.5);
      s.frame.tint = 0x1c1226;
      // Over what has just been added.
      layers.fx.addChild(bar);
    }
    s.frame.visible = bar.visible = seen;
    s.frame.position.set(x - BAR / 2 - 1, y);
    s.frame.scale.set((BAR + 2) / 4, 1.5);
    bar.position.set(x - BAR / 2, y);
    bar.scale.set((BAR * health) / 4, 1);
    bar.tint = 0xe5483f;
  }

  /** It grows until it is all there, and then beats until it is life. If something stops it, it goes. `part`: of the wait. */
  private showComing({ bar }: Actor, health: number, gains: number, part: number): void {
    const { assets, layers, time, calm } = this.scene;
    this.coming ??= addSprite(layers.fx, assets.sprite('px'), 0, 0.5);
    this.comes = this.coming.visible = true;
    // Over a bar that may be newer.
    layers.fx.addChild(this.coming);
    this.coming.position.set(bar.x + BAR * health, bar.y);
    this.coming.scale.set((BAR * gains * Math.min(1, part / COMES.whole)) / 4, 1);
    this.coming.tint = !calm && Math.floor(time * COMES.beats) % 2 ? 0xffffff : 0xff9ac8;
  }

  /** Each time that its weight falls, in its loop of walking. */
  private tread(s: Actor, kept: Kept, one: Treads, state: string, feet: number): void {
    const { every, from, show, leaves, sound } = one;
    const treads = Math.floor((loopTicks(this.scene.time, s.id) - from) / every),
      falls = treads !== kept.treads && state === kept.state;
    kept.treads = treads;
    if (!falls || !s.moving) return;
    show?.(this.scene.fx, s.x, s.y, 0);
    if (leaves) this.lying?.add(this.scene.assets.clip(leaves), s.x, s.y + feet);
    play(sound, { x: s.x, y: s.y, maker: s.id });
  }

  /** One of them has fallen there. */
  falls(kind: EnemyKind, x: number, y: number): void {
    if (kind === EnemyKind.LastQueen) this.farewell?.start(x, y);
    this.fell.x = x;
    this.fell.y = y - LOOKS_OVER;
    this.fell.at = this.scene.time;
  }
  /** Where to look once the last night is over, or null when it is time to look at the sun. */
  fallen(): Readonly<{ x: number; y: number }> | null {
    return this.scene.time - this.fell.at < LOOKS_AT_HER ? this.fell : null;
  }
}
