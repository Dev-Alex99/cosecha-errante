import { Leg } from '@ce/shared';
import { bossOf, topOf } from '../alerts.ts';
import { ENEMY_CARDS } from '../entities/index.ts';
import type { Reign } from '../reign.ts';
import type { FrameData } from './moment.ts';

/** How much higher than usual the screen goes at most, as a part of how high it is. */
const MOST = 0.22;
/** What is always left under the feet of whoever plays, and what the head of a boss needs over it. In units. */
const UNDER = 46,
  OVER = 3;
/** Times a second that it goes there: little by little, for nobody to notice. */
const FOLLOWS = 1.1;

/** How much the screen has to go up for the head of the boss to be under its life, and not behind. */
export class Headroom {
  private lift = 0;
  /** Its life. */
  readonly reign: Pick<Reign, 'id' | 'low'>;

  constructor(reign: Pick<Reign, 'id' | 'low'>) {
    this.reign = reign;
  }

  /** In every frame: what to take from `y`, the middle of the screen, which is `h` units high and `w` wide around `x`. */
  step(dt: number, f: FrameData, x: number, y: number, w: number, h: number, scale: number): number {
    this.lift += (this.wanted(f, x, y, w, h, scale) - this.lift) * (1 - Math.exp(-dt * FOLLOWS));
    // At once: whoever plays never leaves the screen.
    return (this.lift = Math.min(this.lift, Math.max(0, h / 2 - UNDER - (f.y - y))));
  }

  private wanted({ b }: FrameData, x: number, y: number, w: number, h: number, scale: number): number {
    const { low } = this.reign,
      boss = low > 0 && b.leg !== Leg.Village ? bossOf(b) : null;
    if (!boss || ENEMY_CARDS[boss.kind].beneath?.[boss.state] !== undefined) return 0;
    if (Math.abs(boss.x - x) > w / 2) return 0;
    const needs = y - h / 2 + low / scale + OVER - topOf(boss),
      most = h * MOST;
    // One that is out of reach is not seen either way: the farther it is, the less it moves the screen.
    return needs <= 0 ? 0 : needs <= most ? needs : Math.max(0, 2 * most - needs);
  }
}
