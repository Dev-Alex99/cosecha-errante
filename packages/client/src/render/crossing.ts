import { ARENA_RX, type BiomeId } from '@ce/shared';
import { SHELL_W } from '../art/land.ts';
import { RAGGED } from './surfaces.ts';
import type { Place } from './terrain.ts';

/** Without a border, it is further than anything. */
const NOWHERE = 1e5;
/** Units per second that it moves at least. The land takes it faster, unless the beast has stopped. */
const LEAST = 22;
/** The same when whoever plays should have been seeing that biome for a while: it runs over the screen. */
const LATE = 420;
/** The same when a pass opens: what there is beyond it comes in with the light. */
const OPENS = 78;
/** Seconds that a biome can take to be ready without it being late. */
const PATIENCE = 4;
/** Where the last of the shell changes. */
const SHELL_END = SHELL_W / 2 + RAGGED.late + RAGGED.shell;
/** The border never starts before this point: the beast is behind it, whole but for its head. */
const HEAD = 420;

/** From one biome to another: where the border between them is, and what there is on each side. */
export class Crossing {
  behind: Place = null;
  ahead: Place = null;
  /** In the world. */
  border = NOWHERE;
  /** Units of land until the beast stops at the pass, where it stays. By then there must be no border on the screen. */
  left = Infinity;
  /** The beast has just gone over a pass. */
  opens = false;
  private wanted: Place = null;
  private waited = 0;
  private pace = LEAST;

  get crosses(): boolean {
    return this.border < NOWHERE;
  }

  /** It goes with the beast, and not over the screen because it is late. */
  get walks(): boolean {
    return this.crosses && this.pace !== LATE;
  }

  /** What there is at that point of the world. */
  at(x: number): Place {
    return x > this.border ? this.ahead : this.behind;
  }

  /** The part of the shell that has changed, from 0 to 1, for what is of the whole screen, such as the sky. */
  get part(): number {
    return this.crosses ? Math.max(0, Math.min(1, (ARENA_RX + 60 - this.border) / (ARENA_RX * 2 + 60))) : 0;
  }

  /**
   * `gone`: units of land since the last frame. `edge`: how far from the middle of the world the screen shows, on the side
   * that shows the most. `unseen`: nobody has seen what happened before this frame, so there is nothing to cross. Returns
   * whether it has another pair of biomes, or none.
   */
  step(
    dt: number,
    gone: number,
    wanted: Place,
    edge: number,
    unseen: boolean,
    isReady: (biome: BiomeId) => boolean,
  ): boolean {
    if (wanted !== this.wanted) {
      this.wanted = wanted;
      this.waited = 0;
    }
    const end = Math.max(edge + RAGGED.land, SHELL_END);
    if (this.crosses) this.border -= Math.max(gone, this.pace * dt, this.hurry(gone, end, LATE * dt));
    const ready = wanted === null || isReady(wanted);
    if (!ready) this.waited += dt;
    if (unseen && ready && (this.crosses || wanted !== this.behind)) return this.settle(wanted);
    if (this.crosses) {
      return this.border < -end && this.settle(this.ahead);
    }
    if (!ready || wanted === this.behind) return false;
    this.ahead = wanted;
    const late = this.behind === null || this.waited > PATIENCE || this.left <= 0;
    this.pace = late ? LATE : this.opens ? OPENS : LEAST;
    this.border = Math.max(HEAD, edge + RAGGED.land);
    return true;
  }

  /** What it has to move so that it is gone when the beast stops at the pass, up to `most`. */
  private hurry(gone: number, end: number, most: number): number {
    return this.left <= 0 ? most : Math.min(most, ((this.border + end) * gone) / (this.left + gone));
  }

  /** There is only that one, without having gone into it. */
  settle(place: Place): boolean {
    this.behind = this.ahead = place;
    this.border = NOWHERE;
    return true;
  }
}
