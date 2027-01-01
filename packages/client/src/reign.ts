import { ENEMIES, Phase, type BossKind, type EnemyView, type Snapshot } from '@ce/shared';
import { bossOf } from './alerts.ts';
import { BANES } from './entities/banes.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import { ENDS, GOES, Bane } from './growth/bane.ts';
import { adorn } from './growth/living.ts';
import { mark } from './page.ts';

/** How long what tells is, in its pixels, and how far it stays from the corners. */
const LONG = { least: 48, most: 220 } as const,
  APART = 6;
/** How wide the heart of the corner and what comes out of it are, in the same pixels: from that it is known how large one is. */
const BEAST_WIDE = 112;
/** In ms: how long its name is read where there is no room for it all the time, and how long its flowers are looked at. */
const NAMED = 3500,
  LOOKED_AT = 1900;
/** Without large letters for that long, in ms, they have gone: then it comes out. */
const AFTER = 450;
/** More than that without news of it, in ticks, is not seeing it fall. */
const CUT = 30;
/** What it is about to get back is all there at that part of the wait. */
const WHOLE = 0.7;

/**
 * Where it goes between the two corners: in the middle of the screen, if it fits there, or of what is left. Null if there is
 * no room between them.
 */
export function placeOf({ from, to, width, px }: { from: number; to: number; width: number; px: number }): {
  middle: number;
  long: number;
} | null {
  const around = 2 * (ENDS + APART),
    center = width / 2,
    side = Math.min(center - from, to - center);
  if ((2 * side) / px - around >= LONG.most) return { middle: center, long: LONG.most };
  const long = Math.floor((to - from) / px - around);
  return long < LONG.least ? null : { middle: (from + to) / 2, long: Math.min(LONG.most, long) };
}

/**
 * The life of the boss of the night, over everything else: who it is, how much it has left and when it changes. It comes
 * out once its name has been read in large letters, and flowers when it falls. If there were two, it is that of the first
 * one: the other has a bar over its head, as all of them do until this arrives (parts/bane.ts).
 */
export class Reign {
  private who = -1;
  /** In a window as narrow as that of a phone held upright, it does not fit: the bar over its head stays. */
  private fits = true;
  private kind: BossKind | null = null;
  private bane: Bane | null = null;
  /** Of the clock of the page: the latest frame, when it can come out, and when it has fallen. */
  private at = 0;
  private from = 0;
  private fell = 0;
  private named = 0;
  private tick = 0;
  /** What is read of its life, in parts of a hundred. */
  private read = -1;
  /** How much it had, the least since it last got a part of it back, and whether it was about to. */
  private life = 1;
  private least = 1;
  private gains = false;
  /** It no longer measures what it should. */
  private isStale = false;
  private readonly name = document.createElement('p');
  private readonly box: HTMLElement;
  private readonly moved: () => void;

  constructor(box: HTMLElement, moved: () => void) {
    this.box = box;
    this.moved = moved;
  }

  /** Whose life is seen here. Until it comes out, and where it does not fit, that is over its head. */
  get id(): number {
    return this.bane ? this.who : -1;
  }
  /** How far down it comes, with its name where that is always read, in px of the page. Nothing while it is not there. */
  get low(): number {
    return this.bane && this.fell === 0 ? this.bottom + 4 : 0;
  }
  private bottom = 0;

  /** In every frame. `word`: what is being said in the largest letters. */
  see(s: Snapshot, word: string): void {
    const now = performance.now(),
      dt = Math.min(0.1, (now - this.at) / 1000),
      boss = s.phase === Phase.Playing ? bossOf(s) : null;
    this.at = now;
    if (word) this.from = now + AFTER;
    if (boss && boss.id === this.who) this.follow(boss, now);
    else if (boss) this.meet(boss, now);
    else if (this.who >= 0) this.lose(s, now);
    this.tick = s.tick;
    // What is said next goes there.
    if (this.fell > 0 && (word !== '' || now - this.fell > LOOKED_AT)) this.leave();
    this.bane?.step(dt);
    const isNamed = now < this.named;
    if (isNamed === this.box.classList.contains('named')) return;
    this.box.classList.toggle('named', isNamed);
    this.moved();
  }

  /** The interface has another size, or the window has: another root grows, as long as there is room for. */
  fit(): void {
    this.isStale = true;
  }

  /** Another game starts. */
  begin(): void {
    this.who = -1;
    this.clear();
  }

  private meet({ id, kind }: EnemyView, now: number): void {
    this.clear();
    this.fits = true;
    this.least = this.life = 1;
    this.gains = false;
    this.who = id;
    this.kind = kind as BossKind;
    this.from = Math.max(this.from, now + AFTER);
  }

  private follow(boss: EnemyView, now: number): void {
    const { kind, state, hp, age } = boss,
      gains = ENEMY_CARDS[kind].regains?.[state] ?? 0;
    // What it gets back comes with the state after that one.
    this.least = (this.gains || gains > 0) && hp > this.life ? hp : Math.min(this.least, hp);
    this.gains = gains > 0;
    this.life = hp;
    // What is already out has its place also while something is said.
    if (now < this.from && !(this.bane && this.isStale)) return;
    if (this.isStale || (!this.bane && this.fits)) this.grow(boss, this.bane === null);
    const { bane } = this;
    if (!bane) return;
    const opened = bane.set(hp, this.least);
    bane.regain(
      gains && Math.min(1 - hp, gains) * Math.min(1, age / (WHOLE * (ENEMIES[kind].states[state].ticks ?? 1))),
    );
    this.tell(hp);
    if (!opened) return;
    this.named = now + NAMED;
    mark('phase', opened);
  }

  private tell(life: number): void {
    const read = Math.ceil(life * 100);
    if (read === this.read) return;
    this.read = read;
    this.box.setAttribute('aria-valuenow', String(read));
  }

  /** It is no longer there. If it has been seen falling, it flowers. */
  private lose(s: Snapshot, now: number): void {
    this.who = -1;
    if (!this.bane || (s.phase !== Phase.Playing && s.phase !== Phase.Won) || s.tick - this.tick > CUT)
      return this.clear();
    this.fell = now;
    this.named = 0;
    this.tell(0);
    this.bane.falls();
    mark('falls', this.box);
  }

  private leave(): void {
    const { bane, box } = this;
    this.bane = null;
    this.fell = 0;
    box.classList.remove('on');
    bane?.leaves();
    setTimeout(() => bane?.el.remove(), GOES * 1000);
    this.moved();
  }
  private clear(): void {
    this.bane?.el.remove();
    this.bane = null;
    this.fell = this.named = 0;
    this.box.classList.remove('on');
    this.box.classList.remove('named');
    this.moved();
  }

  /** Also when the window changes, and then it was already there. */
  private grow({ hp }: EnemyView, anew: boolean): void {
    const { box, name } = this,
      card = BANES[this.kind!];
    this.isStale = false;
    const beast = document.querySelector('#beast')!.getBoundingClientRect(),
      trip = document.querySelector('#trip')!.getBoundingClientRect(),
      // That of the buttons for the fingers is beside the journey.
      pause =
        document.body.classList.contains('touch') &&
        document.querySelector('#touch [data-key=Escape]')?.getBoundingClientRect(),
      to = pause && pause.width > 0 ? Math.min(pause.left, trip.left) : trip.left;
    const place = placeOf({ from: beast.right, to, width: innerWidth, px: beast.width / BEAST_WIDE });
    this.bane?.el.remove();
    this.bane = place && (adorn(() => new Bane(card, place.long, hp, this.least, anew)) ?? null);
    this.fits = this.bane !== null;
    box.classList.toggle('on', this.fits);
    if (!this.bane || !place) return;
    name.textContent = card.name;
    box.style.left = `${Math.round(place.middle)}px`;
    box.setAttribute(
      'aria-label',
      `Vida de ${ENEMY_CARDS[this.kind!].words?.name ?? card.name}`.replace(' de el ', ' del '),
    );
    box.replaceChildren(this.bane.el, name);
    this.bottom = box.getBoundingClientRect().bottom;
    if (anew) this.named = performance.now() + NAMED;
    box.classList.toggle('named', performance.now() < this.named);
    this.moved();
  }
}
