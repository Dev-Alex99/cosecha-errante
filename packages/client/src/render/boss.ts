import { ENEMIES, TICK_RATE, type EnemyView } from '@ce/shared';
import type { Treads, Vigour } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { play } from '../sound/audio.ts';
import type { Actor } from './actors.ts';
import { loopTicks, type Stance } from './clips.ts';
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
/** How many times it lets go of something in each tick, at ease and strained. */
const SHEDS = { calm: 0.12, strained: 0.6 } as const;

interface Kept {
  /** Heavy steps it has taken, counted from any moment. */
  treads: number;
  /** Turns of its heart, which never go back when it goes faster. */
  beats: number;
  /** How much of it is seen, from 0 to 1, and when that was. */
  alpha: number;
  at: number;
}

/** What only somebody that big has. It arrives apart (parts/boss.ts): until then, a boss is one more enemy. */
export class Bosses {
  private readonly kept = new WeakMap<Actor, Kept>();
  private readonly fell = { x: 0, y: 0, at: -Infinity };
  /** What stays on the ground where it has been. */
  lying: Pick<OneShots, 'add'> | null = null;
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** Once its figure has been drawn there. */
  draw(f: FrameData, s: Actor, { kind, hp }: EnemyView, state: string, x: number, y: number, stance: Stance): void {
    const { time } = this.scene,
      def = ENEMIES[kind],
      { feet = 0, treads, vigour, clips } = ENEMY_CARDS[kind];
    let kept = this.kept.get(s);
    if (!kept) this.kept.set(s, (kept = { treads: 0, beats: 0, alpha: 1, at: time }));
    const tall = ('tall' in def && def.tall) || 0;
    let covers = false;
    for (const p of f.b.players) {
      const me = p.id === f.me,
        ahead = y - (me ? f.y : p.y);
      covers ||= !p.absent && Math.abs((me ? f.x : p.x) - x) < def.radius + 14 && ahead > 0 && ahead < feet + tall;
    }
    this.fade(s, kept, covers);
    this.showHealth(s, x, y + feet - s.figure.height - OVER, hp, !def.states[state].untouchable);
    if (vigour) this.stir(s, kept, vigour, clips[state].pace, state, stance);
    if (treads) this.tread(s, kept, treads, state, feet);
    kept.at = time;
  }

  /** It is never still: it breathes, its light beats, and before a blow it gathers itself until it lands. */
  private stir(s: Actor, kept: Kept, vigour: Vigour, pace: string, state: string, { age, left }: Stance): void {
    const { time, calm, fx, lights } = this.scene,
      { dims, keeps = 0, gathers, strains, lands, sheds } = vigour;
    const warns = pace === 'toBlow',
      strain = warns ? age / Math.max(1, age + left) : (strains[state] ?? 0);
    const ticks = Math.min(3, (time - kept.at) * TICK_RATE);
    kept.beats += ticks / lerp(BEATS.calm, BEATS.strained, strain);
    const swell = Math.sin(kept.beats * Math.PI * 2);
    const bounce = pace === 'fromBlow' || lands[state] ? (REBOUND[Math.floor(age)] ?? 0) : 0;
    const taller = bounce || (warns ? -CROUCHES * strain ** 2 : swell * BREATH);
    const low = Math.round(255 - dims * (1 - swell) * (1 - strain * 0.5));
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

  /** Each time that its weight falls, in its loop of walking. */
  private tread(
    s: Actor,
    kept: Kept,
    { state: walks, every, from, show, leaves, sound }: Treads,
    state: string,
    feet: number,
  ): void {
    const treads = Math.floor((loopTicks(this.scene.time, s.id) - from) / every),
      falls = treads !== kept.treads;
    kept.treads = treads;
    if (!falls || !s.moving || !(typeof walks === 'string' ? walks === state : walks.includes(state))) return;
    show?.(this.scene.fx, s.x, s.y, 0);
    if (leaves) this.lying?.add(this.scene.assets.clip(leaves), s.x, s.y + feet);
    play(sound, { x: s.x, y: s.y, maker: s.id });
  }

  /** The last one has fallen there. */
  falls(x: number, y: number): void {
    this.fell.x = x;
    this.fell.y = y - LOOKS_OVER;
    this.fell.at = this.scene.time;
  }
  /** Where to look once the last night is over, or null when it is time to look at the sun. */
  fallen(): Readonly<{ x: number; y: number }> | null {
    return this.scene.time - this.fell.at < LOOKS_AT_HER ? this.fell : null;
  }
}
