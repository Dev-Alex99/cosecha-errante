import type { Place } from './terrain.ts';

/** Seconds until nothing is seen, and until everything is again. */
const CLOSES = 0.25,
  OPENS = 0.5;
/** Seconds that it stays dark at most: by then whoever plays may already be under attack. */
const PATIENCE = 1.5;

/**
 * To a land where the beast already was: from the menu, to a game that goes through another one, or when its pictures were
 * not ready as the beast got there. There is no border to cross: it gets dark for a moment, and when it can be seen again
 * it is where the game says. If on coming in from the menu those pictures take too long, it is on the meadow, and they
 * come in as they do without the menu.
 */
export class Arrival {
  /** How much of the screen is hidden, from 0 to 1. */
  dark = 0;
  private inMenu = false;
  private left = 0;
  private wanted: Place = null;
  private isLate = false;

  /**
   * `shown`: what there is on the screen. `wanted`: where the beast walks.
   * Returns the place to put there now, 'wait' while what there is must stay, or 'go' if this has nothing to say.
   */
  step(dt: number, inMenu: boolean, shown: Place, wanted: Place, isReady: boolean): Place | 'wait' | 'go' {
    const isElsewhere = !inMenu && shown !== null && shown !== wanted;
    if (wanted !== this.wanted) this.isLate = isElsewhere && !isReady;
    this.wanted = wanted;
    if (isElsewhere && (this.inMenu || (this.isLate && isReady))) {
      this.left = PATIENCE;
      this.isLate = false;
    }
    this.inMenu = inMenu;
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
