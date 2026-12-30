import {
  atNightfall,
  BEAST,
  CROPS,
  Crop,
  DAY_TICKS,
  Leg,
  NIGHT_TICKS,
  Phase,
  SAP,
  TICK_RATE,
  UPGRADES,
  untilNightfall,
  type RosterEntry,
  type Snapshot,
} from '@ce/shared';
import type { Assets } from './art/atlas.ts';
import { SAP_NEWS, alarmText, clockText, offerText, sapText, storeText } from './alerts.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import { CROP_CARDS, UPGRADE_CARDS } from './entities/index.ts';
import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from './entities/screen.ts';
import { Icons } from './icons.ts';
import { play } from './sound/audio.ts';
import type { Standing } from './upgrades.ts';
import { Veil, type Scenery, type Sight } from './veil.ts';

/** Shows and sounds something of the interface, on whatever it is about. */
export function mark(moment: ScreenMoment, on?: HTMLElement): void {
  const { sound, motion }: ScreenCard = SCREEN_CARDS[moment];
  play(sound);
  if (on && motion && motion !== 'css' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    on.animate(motion.frames, motion.ms);
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

/**
 * How much the forecast of the next night goes up and down by itself, along the journey: the clock and the food come in
 * steps, of a quarter of a second and of one point. A little more than those two at the fastest pace.
 */
const TREMBLE = 1;

/** What the bar of the journey measures in each leg of it, and once it is over. */
const ROUTE_NAMES = ['Travesía', 'Hasta la última noche', 'Hasta el amanecer', 'Travesía terminada'];

/** La interfaz es DOM, pero solo se toca cuando un valor cambia de verdad. */
export class Hud {
  private readonly cache = new Map<string, string | number | boolean>();
  private readonly slots: { box: HTMLElement; count: HTMLElement }[] = [];
  private bannerTimer = 0;
  /** When the banner goes away, on the clock of the page. While it is held, what it has left. In ms. */
  private bannerEnds = 0;
  private bannerLeft = 0;
  /** Where the mark of the next night is, along the journey, and whether the beast arrives before. */
  private dusk = 0;
  private arrives = false;
  /** What this page has already explained. */
  private readonly told = new Set<string>();
  /** On the bar of the food, a flower that opens when the beast is content. */
  private readonly flower: HTMLCanvasElement;
  private readonly veil = new Veil(['#beast', '#trip', '#mine', '#slots', '#hint', '#cards'].map((sel) => $(sel)));

  readonly icons: Icons;

  constructor(assets: Assets) {
    this.icons = new Icons(assets);
    // What each amount of food gives: flowers, as those of its shell, and a faster pace.
    for (const [id, food] of [
      ['#content', BEAST.content],
      ['#fast', BEAST.wellFed],
    ] as const)
      $(id).style.left = `${(food / BEAST.foodMax) * 100}%`;
    this.flower = this.icons.make('beast.bud', 12);
    $('#content').append(this.flower);
    for (const crop of Object.values(Crop)) {
      const box = document.createElement('div');
      box.className = 'slot';
      const icon = this.icons.make(CROP_CARDS[crop].pickup.lie.clip, 16);
      const count = document.createElement('b'),
        label = document.createElement('small');
      label.textContent = `${crop + 1} · ${CROPS[crop].weapon}`;
      box.append(icon, count, label);
      $('#slots').append(box);
      this.slots.push({ box, count });
    }
  }

  /** `before` is undefined the first time: then nothing has changed for whoever looks. */
  private set<T extends string | number | boolean>(key: string, value: T, apply: (v: T, before?: T) => void): void {
    const before = this.cache.get(key) as T | undefined;
    if (before === value) return;
    this.cache.set(key, value);
    apply(value, before);
  }
  private text(sel: string, value: string): void {
    this.set(sel, value, (v) => {
      $(sel).textContent = v;
      this.veil.stale = true;
    });
  }
  private bar(sel: string, ratio: number, low: boolean, moment: ScreenMoment): void {
    this.set(`${sel}w`, Math.round(ratio * 200) / 200, (v) => {
      $(`${sel} i`).style.transform = `scaleX(${v})`;
    });
    this.set(`${sel}l`, low, (v, before) => {
      $(sel).classList.toggle('low', v);
      if (v && before === false) mark(moment, $(sel));
    });
  }

  /** `tight`: something does not fit in the store. See `isTight`. */
  update(s: Snapshot, me: number, crop: number, hint: string, tight: boolean): void {
    const p = s.players.find((q) => q.id === me);
    this.bar('.bar.heart', s.beastHp / BEAST.hp, s.beastHp < BEAST.hp * 0.3, 'heartLow');
    // Once it has won, hunger no longer hurts it.
    this.bar('.bar.food', s.food / BEAST.foodMax, s.food < 20 && s.phase !== Phase.Won, 'foodLow');
    this.set('fast', s.food > BEAST.wellFed, (v) => $('#fast').classList.toggle('on', v));
    this.set('content', s.content, (v, before) => {
      this.icons.paint(this.flower, v ? 'beast.badge' : 'beast.bud');
      if (before !== undefined && s.phase === Phase.Playing) mark(v ? 'content' : 'discontent', this.flower);
    });
    this.bar('.bar.me', (p?.hp ?? 0) / 100, (p?.hp ?? 100) < 30, 'lifeLow');
    // At the pass there is no way left: the bar goes with the time to the last night, and then to the dawn that wins.
    const won = s.phase === Phase.Won,
      part = won ? 1 : s.leg === Leg.Road ? s.progress : s.leg === Leg.Pass && s.night ? 0 : s.clock;
    this.set('leg', won ? 3 : s.leg, (v, before) => {
      for (const [name, leg] of Object.entries({ pass: Leg.Pass, last: Leg.LastNight, won: 3 }))
        $('#route').classList.toggle(name, v === leg);
      $('#route').setAttribute('aria-label', ROUTE_NAMES[v]);
      if (before !== undefined && v > 0) mark('leg', $('#route'));
    });
    this.set('route', Math.round(part * 200) / 2, (v) => {
      $('#route i').style.transform = `scaleX(${v / 100})`;
      $('#route').setAttribute('aria-valuenow', String(Math.round(v)));
    });
    const span = s.night ? NIGHT_TICKS : DAY_TICKS;
    let there = 0;
    for (const { absent } of s.players) if (!absent) there++;
    const ticks = untilNightfall(s.night, s.clock * span);
    const dusk = atNightfall(s.progress * BEAST.journey, s.food, s.haste, there, ticks);
    if (Math.abs(dusk - this.dusk) >= TREMBLE) this.dusk = dusk;
    this.set('dusk', Math.round(Math.min(1, this.dusk / BEAST.journey) * 200) / 2, (v) => {
      $('#route em').style.width = `${v}%`;
    });
    // It is promised only with that much to spare, and taken back when it is no longer true.
    this.arrives = s.leg === Leg.Road && dusk >= BEAST.journey + (this.arrives ? 0 : TREMBLE);
    this.set('arrives', this.arrives, (v) => $('#route').classList.toggle('arrives', v));
    const left = Math.ceil(((1 - s.clock) * span) / TICK_RATE);
    this.text('#clock', clockText(s, left));
    this.text('#hint', hint);
    const alarm = alarmText(s);
    this.text('#alarm', alarm);
    this.set('alarm', alarm !== '', (v, before) => {
      if (v && before === false) mark('alarm', $('#alarm'));
    });
    this.text('#store', storeText(s.stock, tight));
    this.set('full', tight, (v, before) => {
      $('#store').classList.toggle('full', v);
      if (v && before === false) mark('full', $('#store'));
    });
    this.icons.retry();
    this.slots.forEach(({ box, count }, i) => {
      this.set(`c${i}`, s.stock[i], (v, before) => {
        count.textContent = String(v);
        box.classList.toggle('none', v === 0);
        if (before !== undefined) mark(v > before ? 'gain' : 'spend', box);
      });
      this.set(`s${i}`, crop === i, (v) => box.classList.toggle('on', v));
    });
  }

  /** What the team has collected, what this player has taken, and whether something waits for them. */
  sap(standing: Standing): void {
    const { sap, waiting, taken } = standing;
    // Whoever comes in when there already was some knows as little of it as whoever sees the first one.
    const first = !this.cache.get('sap');
    this.text('#sapText', sapText(standing));
    $('#sap').hidden = sap === 0;
    this.set('taken', taken.join(), (_, before) => {
      $('#taken').replaceChildren(
        ...taken.map((id) => {
          const icon = this.icons.make(UPGRADE_CARDS[id].icon, 20);
          icon.role = 'img';
          icon.ariaLabel = UPGRADES[id].name;
          return icon;
        }),
      );
      const last = $('#taken').lastElementChild;
      if (before !== undefined && last) mark('gain', last as HTMLElement);
    });
    this.set('waiting', waiting, (v, before) => {
      $('#sap').classList.toggle('waits', v > 0);
      if (v <= (before ?? 0)) return;
      mark('offer', $('#sap'));
      this.banner(offerText(first), first ? 5 : undefined);
    });
    this.set('sap', sap, (v, before) => {
      if (before !== undefined && v > before) mark('sap', $('#sap'));
      if (v > 0 && v < SAP.opens[0]) this.banner(SAP_NEWS, 5);
    });
  }

  /** Something of the interface has another size or another place. */
  moved(): void {
    this.veil.stale = true;
  }

  /** Nothing to play with stays hidden behind the interface. After drawing it, which decides where the screen is. */
  clear(scenery: Scenery, sight: Sight): void {
    this.veil.update(scenery, sight);
  }

  team(players: readonly RosterEntry[], me: number): void {
    this.veil.stale = true;
    $('#team').replaceChildren(
      ...players.map((p) => {
        const li = document.createElement('li');
        li.style.setProperty('--c', PLAYER_COLORS[p.id]);
        li.dataset.mark = String(p.id);
        li.classList.toggle('off', !p.online);
        li.textContent = p.name + (p.id === me ? ' (tú)' : p.online ? '' : ' (reconectando)');
        return li;
      }),
    );
  }

  banner(text: string, seconds = 2.4): void {
    const el = $('#banner');
    el.textContent = text;
    el.classList.remove('tip');
    el.classList.add('show');
    mark('banner', el);
    this.endBanner(seconds * 1000);
  }
  /**
   * Something that is good to know, once. It never takes the place of anything else, nor speaks while a plant goes for the
   * heart: then it waits for the next time that it happens.
   */
  tip(text: string): void {
    if (this.told.has(text) || $('#banner').classList.contains('show') || $('#alarm').textContent !== '') return;
    this.told.add(text);
    this.banner(text);
    $('#banner').classList.add('tip');
  }
  /** Takes that away before its time, if it is still what it says. */
  unsay(text: string): void {
    const el = $('#banner');
    if (el.textContent === text) el.classList.remove('show');
  }
  private endBanner(ms: number): void {
    clearTimeout(this.bannerTimer);
    this.bannerEnds = performance.now() + ms;
    this.bannerTimer = window.setTimeout(() => $('#banner').classList.remove('show'), ms);
  }
  /** The game stops, or goes on: what the banner says stays there meanwhile. */
  hold(on: boolean): void {
    if (on) {
      clearTimeout(this.bannerTimer);
      this.bannerLeft = Math.max(0, this.bannerEnds - performance.now());
    } else this.endBanner(this.bannerLeft);
  }
  /** About the connection. It has its own place, so that only the connection can take it away. */
  notice(text: string): void {
    this.set('notice', text, (v, before) => {
      $('#notice').textContent = v;
      if (before !== undefined && (v === '') !== (before === '')) mark(v ? 'offline' : 'online', $('#notice'));
    });
  }
  /** On the crop in the hand. */
  hand(moment: 'choose' | 'denied' | 'last', crop: number): void {
    mark(moment, this.slots[crop].box);
  }
  stats(text: string): void {
    this.text('#stats', text);
  }
}
