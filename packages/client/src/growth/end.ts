import { BIOMES, Leg, Phase, type RosterEntry, type RunState, type Snapshot, type Tale } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { RAMPS } from '../art/palette.ts';
import { OF_THE_SCENE } from '../coming.ts';
import type { OfferedId } from '../entities/gifts.ts';
import type { Icons } from '../icons.ts';
import { END_CARDS } from '../entities/ending.ts';
import type { View } from '../render/view.ts';
import { play } from '../sound/audio.ts';
import { choicesOf, harvestOf, praiseOf, staysOf, storyOf, waitsFor, type Telling } from '../telling.ts';
import { GROUND, dice, type Growth } from './brush.ts';
import {
  BUDS,
  LANDS,
  TREE,
  VILLAGE,
  crownOf,
  fellIn,
  honourOf,
  momentsOf,
  treeOf,
  unseen,
  type Tree,
} from './ending.ts';
import { hamletOf, landOf, queenOf } from './apart.ts';
import { carve } from './letters.ts';
import { Living, adorn, isCalm, still } from './living.ts';
import type { Pieces } from './map.ts';
import { BARK, BLUE, GOLD, PALE, PINK, RED, VINE, flowerOf, walker } from './pieces.ts';
import { portrait } from './portrait.ts';

/** Seconds that the tree takes to come out. */
const GROWS = 4.4;
/** Semitones: the notes of the days go up through these, which never sound wrong together. */
const SCALE = [0, 2, 4, 7, 9];
const FALLING = 34;
/** Where the beast gets to, by the foot of the tree. */
const WALKS = { x: 284, y: 291 } as const;
/** Milliseconds: until a key or a click completes it, and those without any key before something can be chosen. */
const STILL_FIGHTING = 700,
  QUIET = 1000;

/** What the rest of the page lends. What comes in a part of the code is null until it arrives. */
interface Parts {
  readonly map: { readonly pieces: Pieces } | null;
  readonly iconOf: ((id: OfferedId) => ClipName) | null;
  readonly icons: Icons;
}
/** What the page knows of the game that has ended. */
export interface Ended {
  latest: Snapshot | null;
  run: RunState | null;
  roster: readonly RosterEntry[];
  me: number;
}

/** How many pixels of the window one of the picture takes: by halves, so that none is wider than the one next to it. */
export const pixelOf = (width: number, height: number): number =>
  Math.max(1, Math.floor(Math.min(width / TREE.width, height / TREE.height) * 2) / 2);

function el(tag: string, name: string, ...inside: (string | Node)[]): HTMLElement {
  const one = document.createElement(tag);
  one.className = name;
  one.append(...inside);
  return one;
}
/** What its styles read. */
function set(one: HTMLElement, all: Readonly<Record<string, string | number>>): void {
  for (const name in all) one.style.setProperty(`--${name}`, String(all[name]));
}
/** `up`: so many semitones higher. */
const sound = (what: keyof typeof END_CARDS, up = 0): void => play(END_CARDS[what].sound, { up });
const lines = (all: readonly string[]): HTMLElement[] => all.map((line) => el('span', '', line));

/** The end of a journey, over all the window: it takes the place of the plain one, which goes on having the buttons. */
export class Ending {
  private readonly box: HTMLElement;
  private readonly place: HTMLElement;
  private readonly view: View;
  private readonly parts: Parts;
  /** Whether this page was there while it was played: whoever comes later finds the tree. */
  private lived: boolean;
  /** How it ends, while it is seen. The tree comes after it. */
  private scene: ReturnType<NonNullable<View['epilogue']>['tellLast']> = null;
  private ended!: Ended;
  /** The days that have been told, to know whether this is the same journey. Empty: none. */
  private told = '';
  /** Those who played it, with where their name goes, and what is said of whoever has come since. */
  private seats: { id: number; name: HTMLElement; tag: HTMLElement }[] = [];
  private others!: HTMLElement;
  private buttons: { on: HTMLElement; flower: Living }[] = [];
  private notes: number[] = [];
  /** When it began to come out. */
  private since = 0;
  private growing: Living[] = [];
  private opens = 0;
  /** Keys that did nothing when they went down, so neither when they go up. */
  private readonly held = new Set<string>();

  constructor(box: HTMLDialogElement, view: View, parts: Parts) {
    this.box = box;
    // It comes in the middle of a game, or to somebody who already has the results in front.
    this.lived = !box.open;
    this.place = el('div', '');
    this.place.id = 'tale';
    box.querySelector('h2')!.after(this.place);
    this.view = view;
    this.parts = parts;
    addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => this.press(e), true);
    addEventListener('keyup', (e) => this.held.delete(e.code) && e.preventDefault(), true);
    box.addEventListener('click', (e) => this.isDeaf() && this.swallow(e), true);
    for (const type of ['focusin', 'pointerover']) box.addEventListener(type, (e) => this.choose(e.target as Element));
  }

  /** Whenever the window opens, or what it says changes. Of a game that has not ended there is nothing to tell. */
  tell(ended: Ended): void {
    const { latest: at, run } = ended;
    const tale = run?.tale,
      won = at?.phase === Phase.Won;
    // Without the drawings of the map there is no tree: the window says it with words.
    if (at?.phase === Phase.Lobby) return this.clear();
    if (!run || !tale || !at || !this.parts.map || !(won || at.phase === Phase.Lost)) return;
    this.ended = ended;
    const days = JSON.stringify(tale.days);
    if (this.told !== days) {
      this.clear();
      this.told = days;
      this.scene = this.film(run, tale, won);
      if (!this.scene) this.grow();
    } else if (!this.scene) this.name(ended, tale);
  }

  /** How it ends, for whoever was there and is looking. Null if it cannot be seen. */
  private film({ biome, village, seeds }: RunState, { players }: Tale, won: boolean): typeof this.scene {
    const { lived } = this;
    this.lived = false;
    const colors = players.flatMap(({ id, gone }) => (gone ? [] : Number.parseInt(PLAYER_COLORS[id].slice(1), 16)));
    const over = (): void => {
      this.scene = null;
      this.grow();
    };
    const scene =
      lived && !document.hidden
        ? adorn(() => this.view.epilogue?.tellLast(this.view, this.box, { won, biome, village, seeds, colors }, over))
        : null;
    // Nobody is going to see its drawings.
    if (!scene) void this.view.letGo(OF_THE_SCENE);
    return scene ?? null;
  }

  /** The tree, with what is known by then. */
  private grow(): void {
    const { latest, run } = this.ended,
      at = latest!,
      tale = run!.tale!;
    this.since = performance.now();
    adorn(() =>
      this.draw(
        { tale, won: at.phase === Phase.Won, solo: tale.players.length === 1, at, run: run! },
        run!,
        this.parts.map!.pieces,
      ),
    );
    sound('tree');
    this.name(this.ended, tale);
  }

  /** It ended while this page was away: it goes straight to the tree. */
  miss(): void {
    this.lived = false;
  }

  /** A game is being played. */
  hide(): void {
    this.lived = true;
    this.clear();
  }

  private clear(): void {
    if (!this.told) return;
    this.told = '';
    this.scene?.close();
    this.scene = null;
    this.stop();
    clearTimeout(this.opens);
    this.box.classList.remove('told', 'won', 'calm', 'ready');
    this.place.replaceChildren();
  }

  private stop(): void {
    for (const note of this.notes) clearTimeout(note);
    this.notes = [];
    this.growing = [];
  }

  /** Told, and nothing can be chosen yet: those keys and those clicks are still of the game. */
  private isDeaf(): boolean {
    return this.box.matches('.told[open]:not(.ready)');
  }

  private press(e: KeyboardEvent): void {
    // Those of the browser, such as the one that reloads.
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return;
    // One that is held down asks for nothing, however long it is.
    if (!this.isDeaf() && !(e.repeat && this.box.matches('.told[open]'))) return;
    this.held.add(e.code);
    if (e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
    } else this.swallow(e);
  }

  private swallow(e: Event): void {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (this.notes.length > 0) this.hurry();
    // Whoever goes on pressing the keys of the game has not looked yet.
    else if (e.type === 'keydown') this.settle();
  }

  /** All of it is out: in a moment, something can be chosen. */
  private settle(): void {
    clearTimeout(this.opens);
    this.opens = window.setTimeout(() => {
      this.box.classList.add('ready');
      // The click that completed it may have taken the focus away.
      const [{ on }] = this.buttons;
      on.focus();
      this.choose(on);
    }, QUIET);
  }

  /** Whoever does not want to wait sees all of it at once. */
  private hurry(): void {
    // Whoever was still fighting when it ended has not asked for anything.
    if (performance.now() - this.since < STILL_FIGHTING) return;
    for (const living of this.growing) living.turn(true, 0.01);
    this.stop();
    this.box.classList.add('calm');
    this.finish();
    this.settle();
  }
  private finish(): void {
    sound(this.box.classList.contains('won') ? 'crown' : 'hope');
  }

  private fit(): void {
    if (this.told) set(this.box, { px: `${pixelOf(innerWidth, innerHeight)}px` });
  }

  private choose(target: Element): void {
    const chosen = target.closest('button');
    if (!chosen || !this.box.matches('.ready')) return;
    for (const { on, flower } of this.buttons) flower.turn(on === chosen, 0.22);
  }

  private draw(telling: Telling, run: RunState, pieces: Pieces): void {
    const { won, tale, at, solo } = telling,
      calm = isCalm();
    const tree: Tree = { lands: run.lands, days: tale.days, won, met: won || at.leg === Leg.Return },
      moments = momentsOf(tree);
    this.box.classList.add('told');
    this.box.classList.toggle('won', won);
    this.box.classList.toggle('calm', calm);
    this.fit();

    const grow = (growth: Growth, x: number, y: number, from: number, lasts: number): Living => {
      const living = new Living(growth);
      this.put(living.el, x, y);
      living.turn(true, calm ? 0.01 : lasts * GROWS, calm ? 0 : from * GROWS);
      if (!calm) this.growing.push(living);
      return living;
    };
    const say = (name: string, x: number, y: number, from: number, ...inside: (string | Node)[]): HTMLElement => {
      const one = this.put(el('div', `said ${name}`, ...inside), x, y);
      set(one, { after: `${from * GROWS}s` });
      return one;
    };

    if (won) {
      adorn(() => this.petals());
      this.put(el('div', 'walks', still(walker())), WALKS.x, WALKS.y);
    }
    grow(treeOf(tree), 0, 0, 0, 1);
    run.lands.forEach((biome, i) => {
      const { x, y } = LANDS[i],
        there = moments.lands[i] + 0.12,
        isSeen = tree.met || i <= run.stretch;
      // Of an old journey its days may not be known, but nobody gets past a land with its boss alive.
      const land = landOf(pieces, biome, i < run.stretch || at.leg === Leg.Village || fellIn(tale.days, biome));
      grow(isSeen ? land : unseen(land), x - land.width / 2, y - GROUND, there, 0.14);
      const isLeft = x < TREE.middle;
      const told = isSeen ? harvestOf(tale, i) : [waitsFor(solo)];
      const edge = x + (isLeft ? -1 : 1) * (land.width / 2 + 4);
      say(isLeft ? 'land left' : 'land', edge, y - 24, there, el('b', '', BIOMES[biome].name), ...lines(told));
    });
    const crown = crownOf(tree);
    if (won) {
      grow(crown.growth, crown.x, crown.y, moments.last, 0.12);
      this.honours(run, { grow, say });
    }
    if (tree.met) {
      const queen = queenOf(pieces, won),
        x = TREE.middle - queen.width / 2;
      grow(queen, x, TREE.top + (won ? 9 : 2) - GROUND, moments.last + (won ? 0.05 : -0.2), 0.12);
    }

    if (!won) grow(crown.growth, crown.x, crown.y, moments.last, 0.12);

    const wood = { tones: won ? BARK : PALE, leaves: VINE, petals: PINK };
    // Of a room where only one was left, it is said to one, also for whoever hears it.
    const name = won ? (solo ? '¡Llegaste!' : '¡Llegaron!') : 'La bestia cayó';
    this.box.querySelector('h2')!.textContent = name;
    const title = carve(name, wood, 28, 330);
    if (title) grow(title, TREE.middle - title.width / 2, won ? -5 : 2, 0, 0.2);
    say('story', TREE.middle, won ? 43 : 48, 0.08, ...storyOf(telling).map((line) => el('p', '', line)));

    const { decided, did, killed } = choicesOf(tale);
    say('choices', 414, won ? 209 : 205, 0.6, el('b', '', decided), ...lines([did]), el('small', '', killed));

    const hamlet = hamletOf(pieces, pieces.rebuiltOf(run.village));
    grow(hamlet, VILLAGE.x - hamlet.width / 2, VILLAGE.y - GROUND, 0.22, 0.12);
    say('stays', VILLAGE.x + 24, 246, 0.7, el('b', '', 'El pueblo'), ...lines(staysOf(telling)));

    this.people(telling, run, { grow, say });
    this.sprouts(grow);
    if (calm) return this.settle();
    moments.days.forEach(({ at: opens, blooms }, i) => {
      const up = SCALE[i % SCALE.length] + 12 * Math.floor(i / SCALE.length);
      this.later(opens, () => sound(blooms ? 'dayBlooms' : 'dayWithers', blooms ? up : 0));
    });
    this.later(moments.last, () => this.finish());
    // Until here a key only says that nobody wants to wait.
    this.later(1, () => {
      this.stop();
      this.settle();
    });
  }

  /** What the group is remembered for since the last village, in its flower. */
  private honours({ village }: RunState, { grow, say }: { grow: Grow; say: Say }): void {
    (this.view.cast?.honours?.take(village) ?? []).forEach(({ name, tones, hat }, i) => {
      const flower = honourOf(i, tones),
        from = 0.84 + i * 0.03;
      if (!flower) return;
      const { x, y, said } = flower.at;
      grow(flower.growth, flower.x, flower.y, from, 0.08);
      hat.className = 'grown said';
      set(hat, { w: hat.width, h: hat.height, after: `${(from + 0.07) * GROWS}s` });
      this.put(hat, x - hat.width / 2, y - 4 - hat.height);
      say(`honour ${said}`, x + (said === 'left' ? -12 : 12), y - 6, from + 0.07, el('b', '', name));
      if (!isCalm()) this.later(from + 0.07, () => play('hatOpens', { up: i * 2 }));
    });
  }

  private later(from: number, what: () => void): void {
    this.notes.push(window.setTimeout(what, from * GROWS * 1000));
  }

  private put(one: HTMLElement, x: number, y: number): HTMLElement {
    set(one, { x: Math.round(x), y: Math.round(y) });
    this.place.append(one);
    return one;
  }

  private people({ tale, won, solo }: Telling, { players }: RunState, { grow, say }: { grow: Grow; say: Say }): void {
    const praise = praiseOf(tale),
      { iconOf, icons } = this.parts;
    this.seats = tale.players.map(({ id, gone }, i) => {
      const x = i < 2 ? 22 : 436,
        y = solo ? 318 : 298 + (i % 2) * 33,
        from = 0.72 + i * 0.05;
      const flower = flowerOf(15, PETALS[id], 8);
      grow(flower, x - flower.width / 2, y - flower.height / 2, from, 0.1);
      adorn(() => {
        const who = portrait(
          this.view.assets,
          won ? 'player.cheer' : 'player.grieve',
          1,
          PLAYER_COLORS[id],
          solo ? undefined : BUST,
        );
        who.className = 'grown said';
        set(who, { w: who.width, h: who.height, after: `${from * GROWS}s` });
        this.put(who, x - who.width / 2, y + (solo ? 12 : 10) - who.height);
      });
      // Whoever has that number now may be somebody else.
      const mine = (!gone && players.find((one) => one.id === id)?.upgrades) || [];
      const taken = el('i', ''),
        name = el('b', '', 'Alguien'),
        tag = el('b', '');
      if (iconOf) taken.append(...mine.map((id) => icons.make(iconOf(id as OfferedId), 20)));
      say('who', x + 19, y - 12, from, el('div', '', name, tag, taken), ...lines([praise.get(id) ?? '']));
      return { id, name, tag };
    });
    this.others = this.put(el('div', 'others'), 8, 20);
    this.others.role = 'status';
  }

  /** The tree is of those who played, also when they leave: whoever comes later is in the room, but not in it. */
  private name({ roster, me }: Ended, { players }: Tale): void {
    const played = new Set(players.flatMap(({ id, gone }) => (gone ? [] : id)));
    for (const { id, name, tag } of this.seats) {
      const one = played.has(id) && roster.find((one) => one.id === id);
      if (one) name.textContent = one.name;
      tag.textContent = !played.has(id) ? '(se fue)' : id === me && players.length > 1 ? '(tú)' : '';
    }
    const others = roster
      .filter(({ id }) => !played.has(id))
      .map(({ id, name }) => (id === me ? `${name} (tú)` : name));
    this.others.textContent = others.length > 0 ? `También en la sala: ${others.join(', ')}` : '';
  }

  /** As in the menu: a bud for each thing that can be chosen, and the flower of the one that is going to be. */
  private sprouts(grow: Grow): void {
    this.buttons = ['#go', '#leave'].map((sel, i) => {
      const on = this.box.querySelector<HTMLElement>(sel)!,
        { x, y } = BUDS[i],
        bud = flowerOf(3, PINK, 4),
        open = flowerOf(8, PINK, 7);
      set(on, { x: x + 11, y });
      grow(bud, x - bud.width / 2, y - bud.height / 2, 0.24, 0.05);
      const flower = new Living(open);
      this.put(flower.el, x - open.width / 2, y - open.height / 2);
      return { on, flower };
    });
  }

  /** They fall for as long as the window is open. Its styles move them. */
  private petals(): void {
    const fall = el('div', 'petals');
    for (let i = 0; i < FALLING; i++) {
      const one = el('i', ''),
        roll = (n: number): number => dice(i * 5 + n, 3);
      set(one, {
        x: Math.round(roll(0) * TREE.width),
        long: `${7 + roll(1) * 6}s`,
        ago: `${-roll(2) * 13}s`,
        drift: Math.round(roll(3) * 90 - 20),
      });
      one.style.background = [PINK[1], PINK[2], RED[2]][i % 3];
      fall.append(one);
    }
    this.place.append(fall);
  }
}
type Grow = (growth: Growth, x: number, y: number, from: number, lasts: number) => Living;
type Say = (name: string, x: number, y: number, from: number, ...inside: (string | Node)[]) => HTMLElement;
/** As much of each one as fits over the next one, from the top of their hat or of their hands. */
const BUST = 25;
/** Of the flower of each player, as they wear. */
const PETALS = [BLUE, GOLD, RAMPS.linen.slice(1), RAMPS.locust] as const;
