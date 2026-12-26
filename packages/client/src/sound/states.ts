import { growthOf } from '../entities/card.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../entities/index.ts';
import { PLAYER_CARDS, bearingOf } from '../entities/player.ts';
import { stateAt, type Moment } from '../render/moment.ts';
import { play } from './audio.ts';

/** What each one of a kind was doing in the last frame. */
class Known {
  private readonly all = new Map<number, { id: number; doing: string; frame: number }>();
  private frame = 0;

  /** Whether it has just started doing it. */
  starts(id: number, doing: string): boolean {
    const one = this.all.get(id);
    if (!one) {
      this.all.set(id, { id, doing, frame: this.frame });
      return true;
    }
    one.frame = this.frame;
    if (one.doing === doing) return false;
    one.doing = doing;
    return true;
  }

  /** Forgets whoever was not there in this frame. */
  sweep(): void {
    for (const { id, frame } of this.all.values()) if (frame !== this.frame) this.all.delete(id);
    this.frame++;
  }
}

/**
 * Plays the sound of what each one starts to do, at the moment it is drawn. It sees the same as the screen, so nobody who
 * draws has to know about sound.
 */
export class StateSounds {
  private readonly players = new Known();
  private readonly enemies = new Known();
  private readonly plots = new Known();
  private readonly shots = new Known();
  private readonly doing = { state: '', age: 0 };

  update(moment: Moment): void {
    const { b } = moment;
    for (const p of b.players) {
      const bearing = bearingOf(p);
      if (this.players.starts(p.id, bearing)) play(PLAYER_CARDS[p.id].sounds[bearing]);
    }
    for (const e of b.enemies.values()) {
      const { state } = stateAt(moment, e, this.doing);
      if (this.enemies.starts(e.id, state)) play(ENEMY_CARDS[e.kind].sounds[state]);
    }
    for (let i = 0; i < b.plots.length; i++) {
      const growth = growthOf(b.plots[i]);
      if (growth !== null && this.plots.starts(i, growth)) play(CROP_CARDS[b.plots[i].crop].sounds[growth]);
    }
    for (const s of b.shots.values()) if (this.shots.starts(s.id, 'flying')) play(SHOT_CARDS[s.kind].sound);
    this.players.sweep();
    this.enemies.sweep();
    this.plots.sweep();
    this.shots.sweep();
  }
}
