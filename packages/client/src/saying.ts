import { waitFor } from './asleep.ts';
import type { News } from './entities/pass.ts';
import type { JourneyMap } from './growth/map.ts';
import type { Title } from './growth/title.ts';
import { mark, write } from './page.ts';

// What is said in the middle of the screen: the largest words with what goes under them, the map of the journey and the
// news. There is room for one of them, so they take turns, and none comes in until the one before has gone.

/** What is longer explains something: it goes on a leaf, smaller, and not in the middle of what is happening. */
const SHORT = 40;
/** In ms. What any of them takes to go, as in the styles and in `Title` and `JourneyMap`. */
const GOES = 400,
  /** For how long the largest words are seen at least, and the map: until the beast gets to where it is. */
  WORD_SEEN = 2400,
  MAP_SEEN = 3500,
  /** What it takes to read what is said only once. It stays for twice as long. */
  READ = 4000,
  /** With more than that left of what is of use only now, there has been no time to read it. */
  HASTY = 3000;

interface Said {
  text: string;
  /** In ms. */
  lasts: number;
  /** What grows over it, in the largest letters. */
  word: string;
  /** It warns of a danger: it waits for nobody. */
  danger: boolean;
  /** It teaches: smaller. */
  tip: boolean;
}
const isMap = (one: Said | 'map' | null): one is 'map' => one === 'map';

export class Saying {
  /** The largest letters. Until they arrive, the rest says it all. */
  title: Title | null = null;
  map: JourneyMap | null = null;
  /** A boss is where all this is said: what comes without the largest letters goes to the foot of the screen. See edges.ts. */
  low = false;
  /** To say, for a while, as soon as nothing else is being said. */
  untold = '';
  /** What is there now, since when and until when, on the clock of the page. */
  private now: Said | 'map' | null = null;
  private since = 0;
  private ends = 0;
  /** When the last one will have gone. */
  private free = 0;
  /** Who waits: some large words, some news, which are only the last ones, and the map. */
  private words: Said | null = null;
  private news: Said | null = null;
  private ahead = false;
  private timer = 0;
  /** The screen is not where it is going to stay yet. Only what warns of a danger is said meanwhile. */
  private waits = false;
  /** Everybody sleeps, and what is of the land before is still to go. */
  private sleeps = false;
  /** When the game stopped, or 0. */
  private held = 0;
  /** What it says, if it is the last of `untold`, or if it was of use only now. */
  private telling = '';
  private hasty = '';
  /** What this page has already explained. */
  private readonly told = new Set<string>();
  private readonly el: HTMLElement;
  /** Something has another size or another place. */
  private readonly moved: () => void;

  constructor(el: HTMLElement, moved: () => void) {
    this.el = el;
    this.moved = moved;
  }

  /** The largest word that there is now, or nothing. */
  get word(): string {
    return this.now === null || isMap(this.now) ? '' : this.now.word;
  }

  /** There is one, or it waits for its turn. */
  get isTitled(): boolean {
    return this.word !== '' || this.words !== null;
  }

  /** What warns of a danger takes the place of anything else at once. The rest wait for their turn. Nothing to say: silence. */
  say([text, seconds = 2.4, word = '', map = false, danger = false]: News): void {
    if (text === '') return this.hush(seconds);
    const one = { text, lasts: seconds * 1000, word, danger, tip: word === '' && text.length > SHORT };
    if (map) this.ahead = true;
    if (danger && !this.held) {
      this.stop();
      this.title?.drop();
      this.map?.drop();
      return this.put(one);
    }
    if (word) this.words = one;
    else this.news = one;
    this.turn();
  }

  /** What was going to be said no longer matters, what is there goes, and nothing else is said for that many seconds. */
  hush(seconds = 0): void {
    this.words = this.news = null;
    this.ahead = false;
    this.leave();
    this.free = Math.max(this.free, performance.now() + seconds * 1000);
  }

  /** Another game starts: nothing of the one before is left to say. */
  begin(): void {
    this.hush();
    this.free = 0;
    this.sleeps = false;
  }

  /** Everybody falls asleep, to wake up in another land. */
  sleep(): void {
    this.sleeps = true;
  }
  /**
   * It is still dark: what there was of the land before goes at once, unseen, and what was waiting there is no longer said.
   * The first time that it is asked for after each sleep, by what has just arrived or by the day that is going to be told:
   * either may come before, and that day is not to be lost.
   */
  wake(): void {
    if (!this.sleeps) return;
    this.sleeps = false;
    this.words = this.news = null;
    this.ahead = false;
    if (this.now === null) return;
    this.stop();
    this.title?.drop();
    this.map?.drop();
    this.free = 0;
    this.turn();
  }

  /** In every frame: whether there is something else on the screen that has to end before. What is already said stays. */
  wait(on: boolean): void {
    if (on === this.waits) return;
    this.waits = on;
    this.turn();
  }

  /**
   * In every frame: whether the map may be over the game, whether it may still come out later, and whether it would cover
   * what somebody is building, who sees it afterwards.
   */
  step(clear: boolean, later: boolean, building: boolean): void {
    if (!later) this.ahead = false;
    if (isMap(this.now) && !(clear && !building && this.map?.isOut)) {
      this.ahead = clear && building && performance.now() - this.since < MAP_SEEN;
      this.leave();
    }
    const isNext = this.ahead && clear && !building && this.now === null && this.words === null && this.news === null;
    if (!isNext || this.waits || performance.now() < this.free) return;
    this.ahead = false;
    if (!this.map?.cross()) return;
    this.now = 'map';
    this.since = performance.now();
    this.moved();
  }

  /**
   * Something that is good to know, once. It never takes the place of anything else. `now`: later it is of no use, so the
   * usual news give way to it, but neither what warns of a danger nor the largest letters. `alarm`: a plant goes for the
   * heart, and then it waits until it is asked for again.
   */
  tip(text: string, seconds: number | undefined, now: boolean, alarm: boolean): void {
    if (this.told.has(text)) return;
    const { now: there } = this;
    if (now && !alarm && there !== null && !isMap(there) && !there.word && !there.danger) {
      // What was good to know is told again another time.
      this.told.delete(there.text);
      this.leave();
    }
    if (now && !alarm) this.news = null;
    if (!this.advise(text, seconds, alarm)) return;
    this.told.add(text);
    if (now) this.hasty = text;
  }
  /** The same, as many times as it is asked for. Returns whether it has been said. */
  advise(text: string, seconds = 2.4, alarm = false): boolean {
    const isBusy = this.now !== null || this.words !== null || this.news !== null || this.held > 0 || this.waits;
    if (alarm || isBusy || performance.now() < this.free) return false;
    this.put({ text, lasts: seconds * 1000, word: '', danger: false, tip: true });
    return true;
  }
  /** What nobody would say again. */
  tell(alarm: boolean): void {
    if (!this.untold || !this.advise(this.untold, (READ * 2) / 1000, alarm)) return;
    this.telling = this.untold;
    this.untold = '';
  }
  /** Takes that away before its time, if it is still what it says or what it was going to say. */
  unsay(text: string): void {
    if (this.news?.text === text) this.news = null;
    if (this.now !== null && !isMap(this.now) && !this.now.word && this.now.text === text) this.leave();
  }

  /** The game stops, or goes on: what is said stays there meanwhile, but for the map. The menu has its own. */
  hold(on: boolean): void {
    if (on === this.held > 0) return;
    this.el.classList.toggle('held', on);
    if (on) {
      if (isMap(this.now)) this.leave();
      clearTimeout(this.timer);
      this.held = performance.now();
      return;
    }
    const stopped = performance.now() - this.held;
    this.free += stopped;
    this.held = 0;
    this.since += stopped;
    this.ends += stopped;
    this.turn();
  }

  /** The word grows where there is room for it. Where there is not, the rest says it. Also when the window changes. */
  fit(): void {
    // On its way out it stays as it was.
    if (this.now === null) return;
    if (isMap(this.now)) return this.map?.fit();
    const { word } = this.now,
      grows = word !== '' && this.title?.show(word) === true;
    if (!grows) this.title?.hide();
    this.el.classList.toggle('under', grows);
    this.moved();
  }

  /** Whoever has to go goes, and whoever can come in comes. */
  private turn(): void {
    clearTimeout(this.timer);
    if (this.held) return;
    const at = performance.now();
    if (this.now !== null) {
      const until = this.until(this.now);
      if (at < until) return this.later(until - at);
      return this.leave();
    }
    const next = this.words ?? this.news;
    // The map comes out after all of it: see `step`.
    if (next === null || this.waits) return;
    if (at < this.free) return this.later(this.free - at);
    if (next === this.words) this.words = null;
    else this.news = null;
    this.put(next);
  }
  private later(ms: number): void {
    if (ms < Infinity) this.timer = window.setTimeout(() => this.turn(), ms);
  }
  /** When that one goes: sooner if somebody waits, but for what warns of a danger. The map goes by itself. */
  private until(one: Said | 'map'): number {
    const isAwaited = this.words !== null || this.news !== null;
    if (isMap(one)) return isAwaited ? this.since + MAP_SEEN : Infinity;
    if (!isAwaited || one.danger) return this.ends;
    return one.word ? Math.min(this.ends, this.since + WORD_SEEN) : 0;
  }

  private put(one: Said): void {
    const { el } = this;
    write(el, one.text);
    if (one.word) {
      const said = document.createElement('span');
      said.textContent = one.word + (one.word.endsWith('!') ? ' ' : '. ');
      el.prepend(said);
    }
    this.now = one;
    const isLow = this.low && !one.word;
    el.classList.toggle('low', isLow);
    // Since it can be read.
    this.since = performance.now() + waitFor(el);
    this.ends = this.since + one.lasts;
    el.classList.add('show');
    this.fit();
    el.classList.toggle('tip', one.tip || isLow);
    mark('banner', el);
    this.turn();
  }

  private leave(): void {
    if (this.now !== null) this.free = performance.now() + GOES;
    this.stop();
    this.turn();
  }
  private stop(): void {
    clearTimeout(this.timer);
    const left = this.ends - performance.now();
    // If there was no time to read it, it waits for its moment, or has not been told.
    if (this.telling && left > READ) this.untold = this.telling;
    if (left > HASTY) this.told.delete(this.hasty);
    this.telling = this.hasty = '';
    if (isMap(this.now)) this.map?.hide();
    this.now = null;
    this.el.classList.remove('show');
    this.title?.hide();
    this.moved();
  }
}
