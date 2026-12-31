import type { Place } from './terrain.ts';

/** Seconds until nothing is seen, and until everything is again. */
const CLOSES = 0.25,
  OPENS = 0.5;
/** Seconds that it stays dark at most: by then whoever plays may already be under attack. */
const PATIENCE = 1.5;

/**
 * To a land where the beast already was, or never walked to: behind the menu, on the way from it to a game, or when the
 * pictures were not ready as the beast got there. There is no border to cross: it gets dark for a moment, and when it can
 * be seen again it is where it has to be. The page opens like that too. If on coming in those pictures take too long, it
 * is on the meadow: in the menu it gets dark again when they come, and in a game they come in as they do without the menu.
 */
export class Arrival {
  /** How much of the screen is hidden, from 0 to 1. */
  dark = 0;
  /** Null until the first frame. */
  private inMenu: boolean | null = null;
  private left = 0;
  private time = 0;
  private wanted: Place = null;
  private isLate = false;

  /**
   * `time`: of the scene, in seconds. `shown`: what there is on the screen. `wanted`: where the beast walks.
   * Returns the place to put there now, 'wait' while what there is must stay, or 'go' if this has nothing to say.
   */
  step(time: number, inMenu: boolean, shown: Place, wanted: Place, isReady: boolean): Place | 'wait' | 'go' {
    const dt = time - this.time,
      before = this.inMenu,
      isElsewhere = shown !== wanted && (inMenu || shown !== null);
    this.time = time;
    if (wanted !== this.wanted) this.isLate = isElsewhere && !isReady;
    this.wanted = wanted;
    this.inMenu = inMenu;
    if (before === null && inMenu) {
      this.dark = 1;
      this.left = PATIENCE;
    } else if (this.left <= 0 && isElsewhere && (inMenu ? isReady : before || (this.isLate && isReady)))
      this.left = PATIENCE;
    if (this.left > 0) {
      this.left -= dt;
      this.dark = Math.min(1, this.dark + dt / CLOSES);
      if (this.dark < 1 || (!isReady && this.left > 0)) return 'wait';
      this.left = 0;
      return isReady ? wanted : null;
    }
    this.dark = Math.max(0, this.dark - dt / OPENS);
    return 'go';
  }
}
