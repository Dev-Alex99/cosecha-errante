import {
  atNightfall,
  BEAST,
  DAY_TICKS,
  Leg,
  NIGHT_TICKS,
  Phase,
  SAP,
  STRETCHES,
  TICK_RATE,
  UPGRADES,
  isQuiet,
  untilNightfall,
  type RosterEntry,
  type RunState,
  type Snapshot,
} from '@ce/shared';
import { SAP_NEWS, alarmText, beaten, bossOf, clockText, isLeft, offerText, sapText, storeText } from './alerts.ts';
import type { Facing } from './facing.ts';
import type { FeedingNews } from './feeding.ts';
import { RAMPS } from './art/palette.ts';
import type { Assets, ClipName } from './art/atlas.ts';
import type { OfferedId } from './entities/gifts.ts';
import type { ScreenMoment } from './entities/screen.ts';
import { Beads, Blossom, LeafBar, RootBar, Stretches, Trip } from './growth/limbs.ts';
import { FOOD, GOLD, LIFE, PINK, layLeaves } from './growth/pieces.ts';
import type { Journey, JourneyMap } from './growth/map.ts';
import { SETS_OUT } from './known.ts';
import type { Title } from './growth/title.ts';
import { councilText, type Council, type Told } from './council.ts';
import { readyText } from './doors.ts';
import { hintUnder } from './hint.ts';
import { Icons } from './icons.ts';
import { teamMate } from './lobby.ts';
import { $, mark, write } from './page.ts';
import type { Standing } from './upgrades.ts';
import { ROUTES, ROUTE_NAMES, ROUTE_OF } from './route.ts';
import { Slots } from './slots.ts';
import type { Scenery, Sight } from './sight.ts';
import type { Veil } from './veil.ts';

/**
 * How much the forecast of the next night goes up and down by itself, along the journey: the clock and the food come in
 * steps, of a quarter of a second and of one point. A little more than those two at the fastest pace.
 */
const TREMBLE = 1;
/** The least food that is seen to get in: it also grows by itself, a little, when some rules change. */
const MEAL = 3;
/** What is longer explains something: it goes on a leaf, smaller, and not in the middle of what is happening. */
const SHORT = 40;
/** Ticks before they leave the village in which everybody falls asleep. style.css takes a little less to cover it all. */
const SLEEPS = 0.8 * TICK_RATE;

/**
 * What the interface is made of. To draw it all takes a slow computer more than two frames, and the menu is moving
 * meanwhile: it stops after each piece, for whoever wants to do something else in between.
 */
export function* growLimbs() {
  yield* layLeaves();
  const life = new RootBar($('.bar.heart'), $('.bar.heart i'), { tones: LIFE, start: 13, light: RAMPS.heart[4] });
  yield;
  const food = new RootBar($('.bar.food'), $('.bar.food i'), { tones: FOOD, start: 3, light: RAMPS.corn[4] });
  yield;
  const trip = new Trip($('#route'), $('#route i'), $('#route em'), $('#route b'));
  yield;
  const stretches = new Stretches($('#stages'));
  yield;
  const mine = new LeafBar($('.bar.me i'));
  yield;
  const beads = new Beads($('#beads'));
  // On the root of the food: the one of a content beast and the one of a beast that hurries.
  const content = new Blossom($('#content'), 2.6, 6.5, PINK, 5),
    fast = new Blossom($('#fast'), 2.6, 6.5, GOLD, 8);
  yield;
  return { life, food, trip, stretches, mine, beads, content, fast };
}
type Limbs = ReturnType<typeof growLimbs> extends Generator<unknown, infer All> ? All : never;

/** Seconds that it takes to read what is said only once. It stays for twice as long. */
const READ = 4;
/** With more than that left of what is of use only now, there has been no time to read it. */
const HASTY = 3;

/** La interfaz es DOM, pero solo se toca cuando un valor cambia de verdad. */
export class Hud {
  private readonly cache = new Map<string, string | number | boolean>();
  private readonly slots: Slots;
  private bannerTimer = 0;
  /** When the banner goes away, on the clock of the page. While it is held, what it has left. In ms. */
  private bannerEnds = 0;
  private bannerLeft = 0;
  /** What it says in the largest letters, if anything. */
  private word = '';
  /** Whether it warns of a danger. */
  private danger = false;
  /** What it says, if it was of use only now. */
  private hasty = '';
  /** Where the mark of the next night is, along the journey, and whether the beast arrives before. */
  private dusk = 0;
  private arrives = false;
  /** What this page has already explained. */
  private readonly told = new Set<string>();
  private roster: readonly RosterEntry[] = [];
  private readonly limbs: Limbs;
  /** The largest letters. Until they arrive, the banner says it all. */
  title: Title | null = null;
  /** What is explained in front of a boss, and when somebody else already feeds the beast. */
  facing: Facing | null = null;
  feeding: FeedingNews | null = null;
  /** To say, for a while, as soon as nothing else is being said. `telling`: the last of it. */
  untold = '';
  private telling = '';
  /** The same with the map of the journey. `ahead`: it still has to be shown. */
  map: JourneyMap | null = null;
  private ahead = false;
  private dawns = false;
  private ate = 0;
  /** What there is to choose from: what is only theirs, what the team does and what it is for. */
  standing: Standing | null = null;
  said: Council | Told | null = null;
  about: 'shell' | 'road' | null = null;
  private council: Council | null = null;
  private road: string | null = null;
  /** The picture of each upgrade, once it has arrived (parts/choices.ts). */
  iconOf: ((id: OfferedId) => ClipName) | null = null;
  /** Those for whom the beast can leave the village. */
  ready: ReadonlySet<number> = new Set();
  private isNext = false;
  /** Until it arrives, nothing is seen through the panels. */
  private veil: Veil | null = null;
  readonly icons: Icons;

  constructor(assets: Assets, limbs: Limbs) {
    this.icons = new Icons(assets);
    this.limbs = limbs;
    // What each amount of food gives: flowers, as those of its shell, and a faster pace.
    for (const [id, food] of [
      ['#content', BEAST.content],
      ['#fast', BEAST.wellFed],
    ] as const)
      $(id).style.setProperty('--at', String(food / BEAST.foodMax));
    // The heart of which both come out.
    $('#beast').prepend(this.icons.make('heart.beat', 42));
    this.slots = new Slots($('#slots'), this.icons);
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
      write($(sel), v);
      this.moved();
    });
  }
  /** `show` is only for what changes on the screen: there are `steps` of it. */
  private bar(
    sel: string,
    ratio: number,
    { steps, low, moment, show }: { steps: number; low: boolean; moment: ScreenMoment; show: (ratio: number) => void },
  ): void {
    // Only what is empty says so. What is left over is of the division: 7 of 100 are 7 steps.
    this.set(`${sel}w`, Math.ceil(ratio * steps - 1e-6) / steps, (v) => {
      show(v);
      $(sel).setAttribute('aria-valuenow', String(Math.round(v * 100)));
    });
    this.set(`${sel}l`, low, (v, before) => {
      $(sel).classList.toggle('low', v);
      if (v && before === false) mark(moment, $(sel));
    });
  }

  /**
   * `tight`: something does not fit in the store, which holds up to `barn` without what is under the ice. See `isTight`. The
   * last one, where in the journey it is and what is under the ice, `iced`.
   */
  update(
    s: Snapshot,
    me: number,
    crop: number,
    hint: string,
    tight: boolean,
    barn: number,
    journey: Journey & Pick<RunState, 'iced' | 'seeds'> = SETS_OUT,
  ): void {
    const { stretch, iced, seeds } = journey;
    const p = s.players.find((q) => q.id === me);
    this.bar('.bar.heart', s.beastHp / BEAST.hp, {
      steps: 200,
      low: s.beastHp < BEAST.hp * 0.3,
      moment: 'heartLow',
      show: (v) => this.limbs.life.set(v),
    });
    this.bar('.bar.food', s.food / BEAST.foodMax, {
      steps: 200,
      // Once it has won, hunger no longer hurts it.
      low: s.food < 20 && s.phase !== Phase.Won,
      moment: 'foodLow',
      show: (v) => this.limbs.food.set(v),
    });
    this.set('cries', s.tearful > 0, (v) => $('.bar.food').classList.toggle('cries', v));
    if (this.ate > 0 && s.food > this.ate + MEAL) mark('fed', $('.bar.food i'));
    this.ate = s.food;
    this.set('fast', s.food > BEAST.wellFed, (v) => {
      $('#fast').classList.toggle('on', v);
      this.limbs.fast.open(v);
    });
    this.set('content', s.content, (v, before) => {
      $('#content').classList.toggle('on', v);
      this.limbs.content.open(v);
      if (before !== undefined && s.phase === Phase.Playing) mark(v ? 'content' : 'discontent', $('#content'));
    });
    this.bar('.bar.me', (p?.hp ?? 0) / 100, {
      steps: 100,
      low: (p?.hp ?? 100) < 30,
      moment: 'lifeLow',
      show: (v) => {
        const leaf = this.limbs.mine.set(v);
        if (leaf) mark('hurt', leaf);
      },
    });
    // At the pass there is no way left: the bar goes with the time to the last night, and then with the life of the Queen.
    const won = s.phase === Phase.Won,
      part = won ? 1 : s.leg === Leg.Road ? s.progress : s.leg === Leg.Pass && s.night ? 0 : beaten(s);
    this.set('leg', won ? 'won' : ROUTE_OF[s.leg], (v, before) => {
      for (const name of ROUTE_NAMES) $('#route').classList.toggle(name, v === name);
      $('#route').setAttribute('aria-label', ROUTES[v]);
      this.limbs.trip.setRoute(v);
      if (before !== undefined && v !== 'road') mark('leg', $('#route'));
    });
    this.set('stretch', won ? STRETCHES : stretch, (v, before) => {
      this.limbs.stretches.set(v);
      if (before !== undefined && v > before) mark('stretch', $('#stages'));
    });
    this.set('stage', stretch, (v) => ($('#stages span').textContent = `Etapa ${v + 1} de ${STRETCHES}`));
    this.set('route', Math.round(part * 200) / 2, (v) => {
      this.limbs.trip.set(v / 100);
      $('#route').setAttribute('aria-valuenow', String(Math.round(v)));
    });
    const span = s.night ? NIGHT_TICKS : DAY_TICKS;
    let there = 0;
    for (const { absent } of s.players) if (!absent) there++;
    const dusk = atNightfall(s.progress * BEAST.journey, s, there, untilNightfall(s.night, s.clock * span));
    if (Math.abs(dusk - this.dusk) >= TREMBLE) this.dusk = dusk;
    this.set('dusk', Math.round(Math.min(1, this.dusk / BEAST.journey) * 200) / 2, (v) => {
      $('#route em').style.left = `${v}%`;
    });
    // It is promised only with that much to spare, and taken back when it is no longer true.
    this.arrives = s.leg === Leg.Road && dusk >= BEAST.journey + (this.arrives ? 0 : TREMBLE);
    this.set('arrives', this.arrives, (v) => {
      $('#route').classList.toggle('arrives', v);
      this.limbs.trip.arrive(v);
    });
    const left = Math.ceil(((1 - s.clock) * span) / TICK_RATE);
    // If the beast dies just then, nobody falls asleep: there is the end of the journey to see.
    const isThere = s.leg === Leg.Village && s.phase === Phase.Playing;
    this.set('asleep', isThere && (1 - s.clock) * span <= SLEEPS, (v) => $('#asleep').classList.toggle('on', v));
    this.text('#clock', clockText(s, left, stretch === STRETCHES - 1));
    this.text('#hint', hintUnder(this.word, hint));
    this.dawns = s.leg === Leg.Return && !bossOf(s);
    const alarm = alarmText(s);
    this.text('#alarm', alarm);
    if (this.untold && this.advise(this.untold, READ * 2)) {
      this.telling = this.untold;
      this.untold = '';
    }
    this.map?.see(s, journey);
    if (!isQuiet(s)) this.ahead = false;
    if (alarm || s.phase !== Phase.Playing) this.map?.hide();
    else if (this.ahead && !$('#banner').classList.contains('show')) {
      this.ahead = false;
      this.map?.cross();
      this.moved();
    }
    this.set('alarm', alarm !== '', (v, before) => {
      if (v && before === false) mark('alarm', $('#alarm'));
    });
    this.facing?.explain(this, s, seeds);
    this.feeding?.explain(this, s, me, crop, this.roster);
    this.text('#store', storeText(s.stock, barn, tight, iced, isLeft(s, barn)));
    this.set('full', tight, (v, before) => {
      $('#store').classList.toggle('full', v);
      if (v && before === false) mark('full', $('#store'));
    });
    this.set('stock', `${s.stock.join()}/${barn}/${iced.join()}`, () => this.limbs.beads.set(s.stock, barn, iced));
    this.text('#council', this.road ?? councilText(s, this.council, this.isNext));
    this.text('#ready', isThere ? readyText(this.ready.has(me), this.ready.size, there, this.council !== null) : '');
    this.icons.retry();
    this.slots.show(seeds, s.stock, crop);
  }

  /**
   * What the team chooses for the shell and where to go from the village, with what this player has said: first, what they
   * still have to say. Null if there is nothing to choose. `next`: what the key is for.
   */
  agree(council: Council | null, crossroads: Told | null, next: string | null = null): void {
    const isShell = council !== null && (council.mine === null || crossroads?.mine !== null),
      said = isShell ? council : crossroads,
      about = said && (isShell ? 'shell' : 'road');
    this.isNext = next === about;
    [this.council, this.said] = [council, said];
    this.road = isShell ? null : (crossroads?.says ?? null);
    $('#council').hidden = !said;
    this.set('voted', !said || said.mine !== null, (v) => $('#council').classList.toggle('waits', !v));
    this.moved();
    // The banner says that the day starts: here it only calls whoever looks at the corner.
    if (about !== null && about !== this.about) mark('offer', $('#council'));
    this.about = about;
  }

  /** What the team has collected, what this player has taken, and whether something waits for them. */
  sap(standing: Standing, next = true): void {
    const { sap, waiting, taken } = (this.standing = standing);
    // Whoever comes in when there already was some knows as little of it as whoever sees the first one.
    const first = !this.cache.get('sap');
    this.text('#sapText', sapText(standing, next));
    $('#sap').hidden = sap === 0;
    const { iconOf } = this;
    // Until their pictures arrive nothing is said of them, so that then none looks like it has just been taken.
    if (iconOf)
      this.set('taken', taken.join(), (_, before) => {
        $('#taken').replaceChildren(
          ...taken.map((id) => {
            const icon = this.icons.make(iconOf(id), 20);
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
      this.explain(offerText(first), first ? 5 : undefined);
    });
    // Beyond the last choice it opens nothing.
    this.set('sap', Math.min(sap, SAP.opens.at(-1) ?? 0), (v, before) => {
      if (before !== undefined && v > before) mark('sap', $('#sap'));
      if (v > 0 && v < SAP.opens[0]) this.explain(SAP_NEWS, 5);
    });
  }

  /** What the corner also says, and stays there: it takes away neither the largest letters nor the forest that comes back. */
  private explain(text: string, seconds?: number): void {
    if (!this.word && !this.dawns) this.banner(text, seconds);
  }

  /** Something of the interface has another size or another place. */
  moved(): void {
    if (this.veil) this.veil.stale = true;
  }

  /** Nothing to play with stays hidden behind the interface. After drawing it, which decides where the screen is. */
  clear(scenery: Scenery, sight: Sight): void {
    this.veil?.update(scenery, sight);
  }

  /** See `Veil.below`. */
  readonly below: Veil['below'] = (pictures, sight) => this.veil?.below(pictures, sight);

  /** What parts/letters.ts brings for it. */
  addLetters(part: { Veil: typeof Veil; Title: typeof Title; FeedingNews: typeof FeedingNews }): void {
    this.addVeil(part.Veil);
    this.title = new part.Title($('#title'));
    this.feeding = new part.FeedingNews();
  }
  addVeil(Made: typeof Veil): void {
    this.veil = new Made(
      ['#beast', '#trip', '#mine', '#slots', '#hint', '#cards', '#banner'].map((sel) => $(sel)),
      [$('#journey')],
    );
  }

  team(players: readonly RosterEntry[], me: number): void {
    this.roster = players;
    this.moved();
    $('#team').replaceChildren(...players.map((one) => teamMate(one, me)));
  }

  /** `word`: what grows over it, in the largest letters. Whoever listens to the page hears both. */
  banner(text: string, seconds = 2.4, word = '', map = false, danger = false): void {
    const el = $('#banner');
    this.cut();
    write(el, text);
    this.word = word;
    this.danger = danger;
    this.map?.hide();
    if (map) this.ahead = true;
    if (word) {
      const said = document.createElement('span');
      said.textContent = word + (word.endsWith('!') ? ' ' : '. ');
      el.prepend(said);
    }
    el.classList.add('show');
    this.fit();
    el.classList.toggle('tip', word === '' && text.length > SHORT);
    this.moved();
    mark('banner', el);
    this.endBanner(seconds * 1000);
  }
  /** The word grows where there is room for it. Where there is not, the banner says it. Also when the window changes. */
  fit(): void {
    const el = $('#banner');
    // On its way out it stays as it was.
    if (!el.classList.contains('show')) return;
    const grows = this.word !== '' && this.title?.show(this.word) === true;
    if (!grows) this.title?.hide();
    el.classList.toggle('under', grows);
    this.moved();
  }
  /** Another game starts: nothing of the one before is left to say, and nothing that is different has just happened. */
  begin(): void {
    this.cut();
    this.ahead = false;
    this.map?.hide();
    this.endBanner(0);
    this.ate = 0;
    this.feeding?.begin();
    this.cache.delete('content');
  }
  /**
   * Something that is good to know, once. It never takes the place of anything else, nor speaks while a plant goes for the
   * heart: then it waits until it is asked for again. `now`: later it is of no use, so the usual news give way to it, but
   * neither what warns of a danger nor the largest letters.
   */
  tip(text: string, seconds?: number, now = false): void {
    if (this.told.has(text)) return;
    if (now && this.word === '' && !this.danger && $('#alarm').textContent === '') {
      // What was good to know is told again another time.
      if ($('#banner').classList.contains('show')) this.told.delete($('#banner').textContent);
      this.cut();
      this.endBanner(0);
    }
    if (!this.advise(text, seconds)) return;
    this.told.add(text);
    if (now) this.hasty = text;
  }
  /** The same, as many times as it is asked for. Returns whether it has been said. */
  advise(text: string, seconds?: number): boolean {
    if (this.map?.isOut || $('#banner').classList.contains('show') || $('#alarm').textContent !== '') return false;
    this.banner(text, seconds);
    $('#banner').classList.add('tip');
    return true;
  }
  /** Takes that away before its time, if it is still what it says. */
  unsay(text: string): void {
    const el = $('#banner');
    if (el.textContent === text) this.endBanner(0);
  }
  /** Something else takes its place. If there was no time to read what nobody would say again, it waits for its moment. */
  private cut(): void {
    if (this.telling && this.bannerEnds - performance.now() > READ * 1000) this.untold = this.telling;
    this.telling = '';
    // Without time to read it, it has not been told.
    if (this.bannerEnds - performance.now() > HASTY * 1000) this.told.delete(this.hasty);
    this.hasty = '';
  }
  private endBanner(ms: number): void {
    clearTimeout(this.bannerTimer);
    this.bannerEnds = performance.now() + ms;
    if (ms > 0) this.bannerTimer = window.setTimeout(() => this.hideBanner(), ms);
    else this.hideBanner();
  }
  private hideBanner(): void {
    $('#banner').classList.remove('show');
    this.word = '';
    this.title?.hide();
  }
  /** The game stops, or goes on: what the banner says stays there meanwhile. */
  hold(on: boolean): void {
    if (on) {
      // The menu has its own.
      this.map?.hide();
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
    this.slots.mark(moment, crop);
  }
  stats(text: string): void {
    this.text('#stats', text);
  }
}
