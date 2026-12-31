import { Phase, sec, type Snapshot } from '@ce/shared';
import { bossOf } from './alerts.ts';
import { ENEMY_CARDS } from './entities/index.ts';

/** A cut in the network shorter than this is not somebody leaving. What is said of the boss at that moment also goes first. */
const GONE = sec(1);

/**
 * When to say why a boss gets weaker, which its health does not show: it is a part of what it has. Once for each player who
 * leaves in front of it. That somebody is back is already seen.
 */
export class Fewer {
  private boss = -1;
  /** Players, a bit for each one: who has been in front of it, and of whom it has been said that they left. */
  private met = 0;
  private told = 0;
  /** Who is missing and nobody has said it, and since when. */
  private gone = 0;
  private since = 0;

  /** What there is to say, or nothing. */
  see(s: Pick<Snapshot, 'phase' | 'enemies' | 'players' | 'tick'>): string {
    const boss = s.phase === Phase.Playing ? bossOf(s) : null;
    if ((boss?.id ?? -1) !== this.boss) {
      this.boss = boss?.id ?? -1;
      this.met = this.told = this.gone = 0;
    }
    if (!boss) return '';
    let here = 0;
    for (const { id, absent } of s.players) if (!absent) here |= 1 << id;
    this.met |= here;
    const gone = this.met & ~here & ~this.told;
    if (gone !== this.gone) {
      this.gone = gone;
      this.since = s.tick;
    }
    // With nobody there, all stops.
    if (gone === 0 || here === 0 || s.tick - this.since < GONE) return '';
    const name = ENEMY_CARDS[boss.kind].words?.name;
    return name ? `Son menos: ${name} irá perdiendo fuerza` : '';
  }

  /** The screen has room for it only at times. */
  said(): void {
    this.told |= this.gone;
  }
}
