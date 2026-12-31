import { TICK_RATE } from './config.ts';
import { Leg, Phase } from './entities.ts';
import { isStop } from './journey.ts';
import { savedOf, type Saved } from './saved.ts';
import type { World } from './world.ts';

const isOver = ({ phase }: World): boolean => phase === Phase.Won || phase === Phase.Lost;
const levelsOf = ({ village }: World): number =>
  Object.values(village.works).reduce((sum, { level }) => sum + level, 0);

/**
 * When what a group has must be written down: the same on the server and alone. It is when the beast lies down at the
 * village, when a level is finished, when the beast leaves, and when the journey ends. Until then, whoever comes back does it
 * at the last village.
 */
export class Keeper {
  private world: World | null = null;
  private leg: Leg = Leg.Road;
  private levels = 0;
  private wasOver = false;
  /** How everything was not long ago: once the beast has left, it is late to look. */
  private last: Saved | null = null;

  /** After each tick. Null if there is nothing new to write. */
  after(w: World): Saved | null {
    if (w !== this.world) this.follow(w);
    const { leg, levels, wasOver } = this;
    this.leg = w.leg;
    this.levels = levelsOf(w);
    this.wasOver = isOver(w);
    if (this.wasOver) return wasOver ? null : savedOf(w);
    if (w.phase !== Phase.Playing) return null;
    if (!isStop(w)) {
      const { last } = this;
      this.last = null;
      return last;
    }
    const isNews = (leg !== Leg.Village && w.leg === Leg.Village) || this.levels > levels;
    if (isNews || !this.last || w.tick % TICK_RATE === 0) this.last = savedOf(w);
    return isNews ? this.last : null;
  }

  /** Everybody has gone. Null if that loses nothing that could be written. */
  atTheEnd(w: World): Saved | null {
    return w.phase === Phase.Playing && isStop(w) ? savedOf(w) : null;
  }

  private follow(w: World): void {
    this.world = w;
    this.leg = w.leg;
    this.levels = levelsOf(w);
    this.wasOver = isOver(w);
    this.last = null;
  }
}
