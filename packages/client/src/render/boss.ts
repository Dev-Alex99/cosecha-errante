import { ENEMIES, type EnemyView } from '@ce/shared';
import type { Treads } from '../entities/card.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import { play } from '../sound/audio.ts';
import type { Actor } from './actors.ts';
import { loopTicks } from './clips.ts';
import { addSprite, type Scene } from './layers.ts';
import type { FrameData } from './moment.ts';

const BAR = 72;
/** From its head to its health. */
const OVER = 9;
/** How much is seen of it while somebody of the team is behind, and how long it takes to change, in seconds. */
const THROUGH = { alpha: 0.5, seconds: 0.2 } as const;
/** How long everybody looks at the one that has just fallen, in seconds: then the sun comes up. */
export const LOOKS_AT_HER = 2.7;
/** From its feet up to what goes in the middle of the screen: what the banner says goes over its head. */
const LOOKS_OVER = 79;

interface Kept {
  /** Heavy steps it has taken, counted from any moment. */
  treads: number;
  /** How much of it is seen, from 0 to 1, and when that was. */
  alpha: number;
  at: number;
}

/** What only somebody that big has. It arrives apart (parts/boss.ts): until then, a boss is one more enemy. */
export class Bosses {
  private readonly kept = new WeakMap<Actor, Kept>();
  private readonly fell = { x: 0, y: 0, at: -Infinity };
  private readonly scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  /** Once its figure has been drawn there. */
  draw(f: FrameData, s: Actor, { kind, hp }: EnemyView, state: string, x: number, y: number): void {
    const { time } = this.scene,
      def = ENEMIES[kind],
      { feet = 0, treads } = ENEMY_CARDS[kind];
    let kept = this.kept.get(s);
    if (!kept) this.kept.set(s, (kept = { treads: 0, alpha: 1, at: time }));
    const tall = ('tall' in def && def.tall) || 0;
    let covers = false;
    for (const p of f.b.players) {
      const me = p.id === f.me,
        ahead = y - (me ? f.y : p.y);
      covers ||= !p.absent && Math.abs((me ? f.x : p.x) - x) < def.radius + 14 && ahead > 0 && ahead < feet + tall;
    }
    this.fade(s, kept, covers);
    this.showHealth(s, x, y + feet - s.figure.height - OVER, hp, !def.states[state].untouchable);
    if (treads) this.tread(s, kept, treads, state);
    kept.at = time;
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
  private tread(s: Actor, kept: Kept, { state: walks, every, from, show, sound }: Treads, state: string): void {
    const treads = Math.floor((loopTicks(this.scene.time, s.id) - from) / every),
      falls = treads !== kept.treads;
    kept.treads = treads;
    if (!falls || !s.moving || !(typeof walks === 'string' ? walks === state : walks.includes(state))) return;
    show?.(this.scene.fx, s.x, s.y, 0);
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
