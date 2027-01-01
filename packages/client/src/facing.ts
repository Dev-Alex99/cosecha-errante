import { Phase, sec, type Seeds, type Snapshot } from '@ce/shared';
import { bossOf, heapsOf } from './alerts.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import type { Hud } from './hud.ts';
import { ofBrowser } from './storage.ts';

// What the interface explains in front of a boss. It arrives with the code of all of them (parts/boss.ts).

/** Seconds to read what a boss does: they are the longest texts, and nobody reads them in peace. */
const BOSS_TIP = 4.5;

/** What is good to know of what a boss does now. `Hud.tip` says it once, as soon as there is nothing else to read. */
export function bossTip(s: Pick<Snapshot, 'enemies' | 'phase'>, seeds: Seeds): string | null {
  const boss = s.phase === Phase.Playing ? bossOf(s) : null;
  const tip = boss && ENEMY_CARDS[boss.kind].words?.tips[boss.state];
  return (typeof tip === 'function' ? tip(seeds) : tip) ?? null;
}

/** Whether later it is of no use. */
function isForNow(s: Pick<Snapshot, 'enemies'>): boolean {
  const boss = bossOf(s);
  return boss !== null && ENEMY_CARDS[boss.kind].words?.now?.[boss.state] === true;
}

/** Of what one leaves, as soon as there is some on the ground. In each browser it is said once: later it is seen. */
export const SPOILS_TIP = 'Lo que deja un jefe no caduca';
const KNOWN = 'ce:spoils';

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
  private knows = ofBrowser.read(KNOWN) !== null;

  explain(hud: Pick<Hud, 'tip' | 'advise'>, s: Snapshot, seeds: Seeds): void {
    // Asked for as long as it does that: the news of its arrival are longer than what it takes to climb.
    const tip = bossTip(s, seeds),
      fewer = this.fewer.see(s);
    if (tip) hud.tip(tip, BOSS_TIP, isForNow(s));
    if (fewer && hud.advise(fewer, 3)) this.fewer.said();
    if (!this.knows && s.phase === Phase.Playing && heapsOf(s.pickups, true) > 0 && hud.advise(SPOILS_TIP)) {
      this.knows = true;
      ofBrowser.write(KNOWN, 'yes');
    }
  }
}
