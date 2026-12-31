import { Deed, MOUTH, Phase, Stage, sec, type RosterEntry, type Snapshot } from '@ce/shared';
import type { Hud } from './hud.ts';

/** Whoever has not fed the beast for this long is no longer doing it. */
const GOES_ON = sec(5);
/** At most these times in a game, and never one right after another. */
const TIMES = 3;
const APART = sec(60);

export const feedingText = (name = 'Otro'): string => `${name} ya le da de comer: cuida el huerto`;

/**
 * When to say that somebody else already feeds the beast: to whoever comes to its mouth with food while there is work in
 * the garden. Whoever then leaves without feeding it has understood, and is not told again.
 */
export class Feeding {
  /** Since when each of the others feeds it without a pause, and the last time. */
  private readonly streaks = new Map<number, { from: number; to: number }>();
  /** Since when this player has been at the mouth, or null if they are not there. */
  private came: number | null = null;
  private times = 0;
  private last = -Infinity;
  /** It has been said in this visit, and they have not fed it since. */
  private heeding = false;
  private seen = -1;

  /** `crop`: what this player has in the hand. Returns who to name, or null if there is nothing to say. */
  see(s: Snapshot, me: number, crop: number): number | null {
    if (s.tick === this.seen || s.phase !== Phase.Playing) return null;
    this.seen = s.tick;
    let atMouth = false;
    for (const { id, downed, deed, deedAge, x, y } of s.players) {
      if (id === me) atMouth = !downed && Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r;
      if (deed !== Deed.Feed) continue;
      const at = s.tick - deedAge;
      if (id === me) {
        if (at > this.last) this.heeding = false;
        continue;
      }
      const streak = this.streaks.get(id);
      if (!streak || at - streak.to > GOES_ON) this.streaks.set(id, { from: at, to: at });
      else streak.to = Math.max(streak.to, at);
    }
    if (!atMouth) {
      if (this.heeding) this.times = TIMES;
      this.came = null;
      return null;
    }
    this.came ??= s.tick;
    if (this.times >= TIMES || s.tick - this.last < APART || s.stock[crop] === 0) return null;
    // An empty bed is work too: what they bring can be planted there.
    if (s.food <= 0 || s.plots.every(({ stage }) => stage === Stage.Growing)) return null;
    for (const { id, absent } of s.players) {
      const streak = this.streaks.get(id);
      if (!absent && streak && streak.from < this.came && s.tick - streak.to <= GOES_ON) return id;
    }
    return null;
  }

  /** The screen has room for it only at times. */
  said(tick: number): void {
    this.times++;
    this.last = tick;
    this.heeding = true;
  }
}

/** It arrives with the large letters (parts/letters.ts). */
export class FeedingNews {
  private feeding = new Feeding();

  begin(): void {
    this.feeding = new Feeding();
  }
  explain(hud: Pick<Hud, 'advise'>, s: Snapshot, me: number, crop: number, roster: readonly RosterEntry[]): void {
    const feeds = this.feeding.see(s, me, crop);
    if (feeds !== null && hud.advise(feedingText(roster.find(({ id }) => id === feeds)?.name), 3.5))
      this.feeding.said(s.tick);
  }
}
