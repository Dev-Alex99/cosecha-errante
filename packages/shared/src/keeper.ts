import { TICK_RATE } from './config.ts';
import { Leg, Phase } from './entities.ts';
import { isOver, isStop } from './journey.ts';
import { savedOf, type Saved } from './saved.ts';
import type { World } from './world.ts';

const levelsOf = ({ village }: World): number =>
  Object.values(village.works).reduce((sum, { level }) => sum + level, 0);

/**
 * When what a group has must be written down: the same on the server and alone. It is when the beast lies down at the
 * village, when a level is finished, when the beast leaves, and when the journey ends. Until then, whoever comes back does it
 * at the last village.
 */
export class Keeper {
  private world: World | null = null;
  /** After the last tick. */
  private was = { leg: Leg.Road as Leg, levels: 0, over: false };
  /** How everything was not long ago: once the beast has left, it is late to look. */
  private last: Saved | null = null;

  /** After each tick. Null if there is nothing new to write. */
  after(w: World): Saved | null {
    const now = { leg: w.leg, levels: levelsOf(w), over: isOver(w) };
    if (w !== this.world) {
      this.world = w;
      this.was = now;
      this.last = null;
    }
    const { was, last } = this;
    this.was = now;
    if (now.over) return was.over ? null : savedOf(w);
    if (w.phase !== Phase.Playing) return null;
    if (!isStop(w)) {
      this.last = null;
      return last;
    }
    const isNews = (was.leg !== Leg.Village && now.leg === Leg.Village) || now.levels > was.levels;
    if (isNews || !last || w.tick % TICK_RATE === 0) this.last = savedOf(w);
    return isNews ? this.last : null;
  }

  /** Everybody has gone. Null if that loses nothing that could be written. */
  atTheEnd(w: World): Saved | null {
    const saved = savedOf(w);
    return saved.journey && saved;
  }
}
