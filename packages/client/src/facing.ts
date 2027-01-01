import { Phase, QUEEN, Shot, sec, type Snapshot } from '@ce/shared';
import { bossOf } from './alerts.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import type { Hud } from './hud.ts';

// What the interface explains in front of a boss. It arrives with the code of all of them (parts/boss.ts).

/** Seconds to read what a boss does: they are the longest texts, and nobody reads them in peace. */
const BOSS_TIP = 4.5;

type Seen = Pick<Snapshot, 'enemies' | 'phase' | 'shots'>;

/** Whether what the Queen has under her jaws is a decoy, which cures nobody. */
const isFooled = ({ shots }: Seen, x: number, y: number): boolean =>
  [...shots.values()].some(
    (s) => s.kind === Shot.Decoy && Math.hypot(s.x - x, s.y - QUEEN.behind - y) <= QUEEN.reach + 1,
  );

/** What is good to know of what a boss does now. `Hud.tip` says it once, as soon as there is nothing else to read. */
export function bossTip(s: Seen): string | null {
  const boss = s.phase === Phase.Playing ? bossOf(s) : null;
  if (!boss || (boss.state === 'eat' && isFooled(s, boss.x, boss.y))) return null;
  return ENEMY_CARDS[boss.kind].words?.tips[boss.state] ?? null;
}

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

/** Both, in every frame. */
export class Facing {
  private readonly fewer = new Fewer();

  explain(hud: Pick<Hud, 'tip' | 'advise'>, s: Snapshot): void {
    // Asked for as long as it does that: the news of its arrival are longer than what it takes to climb.
    const tip = bossTip(s),
      fewer = this.fewer.see(s);
    if (tip) hud.tip(tip, BOSS_TIP);
    if (fewer && hud.advise(fewer, 3)) this.fewer.said();
  }
}
