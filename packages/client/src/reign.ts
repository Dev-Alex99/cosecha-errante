import { ENEMIES, Phase, type BossKind, type EnemyView, type Snapshot } from '@ce/shared';
import { bossOf } from './alerts.ts';
import { BANES } from './entities/banes.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import { ENDS, GOES, HIGH, Bane } from './growth/bane.ts';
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
  private width = 0;
  private height = 0;
  /** There are buttons for the fingers, and that of the pause is beside the journey. */
  private byTouch = false;
  private readonly name = document.createElement('p');
  private readonly box: HTMLElement;
  private readonly moved: () => void;

  constructor(box: HTMLElement, moved: () => void) {
    this.box = box;
    this.moved = moved;
  }

  /** Whose life is seen here, or is about to be. */
  get id(): number {
    return this.fits ? this.who : -1;
  }
  /** How far down it comes, in px of the page. Nothing while it is not there. */
  get low(): number {
    return this.bane && this.fell === 0 ? HIGH * this.px + 4 : 0;
  }
  private px = 2;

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
    this.box.classList.toggle('named', now < this.named);
  }

  /** Another game starts. */
  begin(): void {
    this.who = -1;
    this.clear();
  }

  private meet({ id, kind }: EnemyView, now: number): void {
    this.clear();
    this.width = 0;
    this.fits = true;
    this.who = id;
    this.kind = kind as BossKind;
    this.from = Math.max(this.from, now + AFTER);
  }

  private follow(boss: EnemyView, now: number): void {
    if (now < this.from) return;
    const byTouch = document.body.classList.contains('touch'),
      isSame = this.width === innerWidth && this.height === innerHeight && this.byTouch === byTouch;
    this.byTouch = byTouch;
    if (!isSame || (!this.bane && this.fits)) this.grow(boss, this.bane === null);
    const { bane, box } = this;
    if (!bane) return;
    const { kind, state, hp, age } = boss,
      opened = bane.set(hp),
      gains = ENEMY_CARDS[kind].regains?.[state] ?? 0;
    bane.regain(
      gains && Math.min(1 - hp, gains) * Math.min(1, age / (WHOLE * (ENEMIES[kind].states[state].ticks ?? 1))),
    );
    box.setAttribute('aria-valuenow', String(Math.ceil(hp * 100)));
    if (!opened) return;
    this.named = now + NAMED;
    mark('phase', opened);
  }

  /** It is no longer there. If it has been seen falling, it flowers. */
  private lose(s: Snapshot, now: number): void {
    this.who = -1;
    if (!this.bane || (s.phase !== Phase.Playing && s.phase !== Phase.Won) || s.tick - this.tick > CUT)
      return this.clear();
    this.fell = now;
    this.named = 0;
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
    this.moved();
  }

  /** Also when the window changes, and then it was already there. */
  private grow({ hp }: EnemyView, anew: boolean): void {
    const { box, name } = this,
      card = BANES[this.kind!];
    this.width = innerWidth;
    this.height = innerHeight;
    const beast = document.querySelector('#beast')!.getBoundingClientRect(),
      trip = document.querySelector('#trip')!.getBoundingClientRect(),
      pause = this.byTouch && document.querySelector('#touch [data-key=Escape]')?.getBoundingClientRect(),
      to = pause && pause.width > 0 ? Math.min(pause.left, trip.left) : trip.left;
    this.px = beast.width / BEAST_WIDE;
    const place = placeOf({ from: beast.right, to, width: innerWidth, px: this.px });
    this.bane?.el.remove();
    this.bane = place && (adorn(() => new Bane(card, place.long, hp, anew)) ?? null);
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
    if (anew) this.named = performance.now() + NAMED;
    this.moved();
  }
}
