import { BIOMES, Leg, Phase, type RosterEntry, type RunState, type Snapshot } from '@ce/shared';
import type { Assets, ClipName } from '../art/atlas.ts';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { RAMPS } from '../art/palette.ts';
import type { OfferedId } from '../entities/gifts.ts';
import type { Icons } from '../icons.ts';
import { END_CARDS } from '../entities/ending.ts';
import { play } from '../sound/audio.ts';
import { choicesOf, harvestOf, praiseOf, staysOf, storyOf, waitsFor, type Telling } from '../telling.ts';
import { GROUND, dice, type Growth } from './brush.ts';
import { BUDS, LANDS, TREE, VILLAGE, crownOf, fellIn, momentsOf, treeOf, unseen, type Tree } from './ending.ts';
import { hamletOf, landOf, queenOf } from './apart.ts';
import { carve } from './letters.ts';
import { Living, adorn, isCalm, still } from './living.ts';
import type { Pieces } from './map.ts';
import { BARK, BLUE, DRY, GOLD, PINK, RED, VINE, flowerOf, walker } from './pieces.ts';
import { portrait } from './portrait.ts';

/** Seconds that the tree takes to come out. */
const GROWS = 4.4;
/** Semitones: the notes of the days go up through these, which never sound wrong together. */
const SCALE = [0, 2, 4, 7, 9];
const FALLING = 34;
/** Where the beast gets to, by the foot of the tree. */
const WALKS = { x: 284, y: 291 } as const;
/** Milliseconds. */
const STILL_FIGHTING = 700;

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
  private readonly assets: Assets;
  private readonly parts: Parts;
  /** What has been told, to know whether this is the same one. */
  private told: RunState['tale'] = null;
  private buttons: { on: HTMLElement; flower: Living }[] = [];
  private notes: number[] = [];
  /** When it began to come out. */
  private since = 0;
  private growing: Living[] = [];

  constructor(box: HTMLElement, assets: Assets, parts: Parts) {
    this.box = box;
    this.place = el('div', '');
    this.place.id = 'tale';
    box.prepend(this.place);
    this.assets = assets;
    this.parts = parts;
    addEventListener('resize', () => this.fit());
    addEventListener('keydown', (e) => this.press(e), true);
    box.addEventListener('pointerdown', () => this.hurry());
    for (const type of ['focusin', 'pointerover']) box.addEventListener(type, (e) => this.choose(e.target as Element));
  }

  /** Whenever the window opens, or what it says changes. Of a game that has not ended there is nothing to tell. */
  tell(ended: Ended): void {
    const { latest: at, run } = ended;
    const tale = run?.tale,
      won = at?.phase === Phase.Won;
    const pieces = this.parts.map?.pieces;
    // Without the drawings of the map there is no tree: the window says it with words.
    if (!run || !tale || !at || !pieces || !(won || at.phase === Phase.Lost)) return this.hide();
    // Only who is there may have changed: it does not grow again.
    const again = this.told !== null;
    this.told = tale;
    const telling = { tale, won, solo: tale.players.length === 1, at, run };
    this.stop();
    adorn(() => this.draw(telling, ended, run, pieces, again));
    if (again) return;
    this.since = performance.now();
    sound('tree');
  }

  hide(): void {
    if (!this.told) return;
    this.told = null;
    this.stop();
    this.box.classList.remove('told', 'won', 'calm');
    this.place.replaceChildren();
  }

  private stop(): void {
    for (const note of this.notes) clearTimeout(note);
    this.notes = [];
    this.growing = [];
  }

  /** Until all of it is out, a key does nothing else: it could be the one that leaves. */
  private press(e: KeyboardEvent): void {
    // Those of the browser, such as the one that reloads.
    if (e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return;
    if (this.notes.length === 0 || !this.box.matches('[open]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) this.hurry();
  }

  /** Whoever does not want to wait sees all of it at once. */
  private hurry(): void {
    // Whoever was still fighting when it ended has not asked for anything.
    if (this.notes.length === 0 || performance.now() - this.since < STILL_FIGHTING) return;
    for (const living of this.growing) living.turn(true, 0.01);
    this.stop();
    this.box.classList.add('calm');
    this.finish();
  }
  private finish(): void {
    sound(this.box.classList.contains('won') ? 'crown' : 'hope');
  }

  private fit(): void {
    if (this.told) set(this.box, { px: `${pixelOf(innerWidth, innerHeight)}px` });
  }

  private choose(target: Element): void {
    const chosen = target.closest('button');
    if (!chosen || !this.told) return;
    for (const { on, flower } of this.buttons) flower.turn(on === chosen, 0.22);
  }

  private draw(telling: Telling, ended: Ended, run: RunState, pieces: Pieces, again: boolean): void {
    const { won, tale, at, solo } = telling,
      calm = again || isCalm();
    const tree: Tree = { lands: run.lands, days: tale.days, won, met: won || at.leg === Leg.Return },
      moments = momentsOf(tree);
    this.place.replaceChildren();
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
      const land = landOf(pieces, biome, fellIn(tale.days, biome));
      grow(isSeen ? land : unseen(land), x - land.width / 2, y - GROUND, there, 0.14);
      const isLeft = x < TREE.middle;
      const told = isSeen ? harvestOf(tale, i) : [waitsFor(solo)];
      const edge = x + (isLeft ? -1 : 1) * (land.width / 2 + 4);
      say(isLeft ? 'land left' : 'land', edge, y - 24, there, el('b', '', BIOMES[biome].name), ...lines(told));
    });
    const crown = crownOf(tree);
    if (won) grow(crown.growth, crown.x, crown.y, moments.last, 0.12);
    if (tree.met) {
      const queen = queenOf(pieces, won),
        x = TREE.middle - queen.width / 2;
      grow(queen, x, TREE.top + (won ? 9 : 2) - GROUND, moments.last + (won ? 0.05 : -0.2), 0.12);
    }

    if (!won) grow(crown.growth, crown.x, crown.y, moments.last, 0.12);

    const wood = { tones: won ? BARK : DRY, leaves: VINE, petals: PINK };
    const title = carve(won ? (solo ? '¡Llegaste!' : '¡Llegaron!') : 'La bestia cayó', wood, 28, 330);
    if (title) grow(title, TREE.middle - title.width / 2, won ? -5 : 2, 0, 0.2);
    say('story', TREE.middle, won ? 43 : 48, 0.08, ...storyOf(telling).map((line) => el('p', '', line)));

    const { decided, did, killed } = choicesOf(tale);
    say('choices', 414, won ? 209 : 205, 0.6, el('b', '', decided), ...lines([did]), el('small', '', killed));

    const hamlet = hamletOf(pieces, pieces.rebuiltOf(run.village));
    grow(hamlet, VILLAGE.x - hamlet.width / 2, VILLAGE.y - GROUND, 0.22, 0.12);
    say('stays', VILLAGE.x + 24, 246, 0.7, el('b', '', 'El pueblo'), ...lines(staysOf(telling)));

    this.people(telling, ended, run, { grow, say });
    this.sprouts(grow);
    if (calm) return;
    moments.days.forEach(({ at: opens, blooms }, i) => {
      const up = SCALE[i % SCALE.length] + 12 * Math.floor(i / SCALE.length);
      this.later(opens, () => sound(blooms ? 'dayBlooms' : 'dayWithers', blooms ? up : 0));
    });
    this.later(moments.last, () => this.finish());
    // Until here a key only says that nobody wants to wait.
    this.later(1, () => this.stop());
  }

  private later(from: number, what: () => void): void {
    this.notes.push(window.setTimeout(what, from * GROWS * 1000));
  }

  private put(one: HTMLElement, x: number, y: number): HTMLElement {
    set(one, { x: Math.round(x), y: Math.round(y) });
    this.place.append(one);
    return one;
  }

  private people(
    { tale, won, solo }: Telling,
    { roster, me }: Ended,
    { players }: RunState,
    { grow, say }: { grow: Grow; say: Say },
  ): void {
    const praise = praiseOf(tale),
      { iconOf, icons } = this.parts;
    const there = roster.filter(({ id }) => players.some((one) => one.id === id));
    there.forEach(({ id, name }, i) => {
      const x = i < 2 ? 22 : 436,
        y = solo ? 318 : 298 + (i % 2) * 33,
        from = 0.72 + i * 0.05;
      const flower = flowerOf(15, PETALS[id], 8);
      grow(flower, x - flower.width / 2, y - flower.height / 2, from, 0.1);
      adorn(() => {
        const who = portrait(this.assets, won ? 'player.cheer' : 'player.grieve', 1, PLAYER_COLORS[id]);
        who.className = 'grown said';
        set(who, { w: who.width, h: who.height, after: `${from * GROWS}s` });
        this.put(who, x - who.width / 2, y + 12 - who.height);
      });
      const taken = el('i', '');
      const mine = players.find((one) => one.id === id)?.upgrades ?? [];
      if (iconOf) taken.append(...mine.map((id) => icons.make(iconOf(id as OfferedId), 20)));
      const title = el('b', '', `${name}${!solo && id === me ? ' (tú)' : ''}`);
      say('who', x + 19, y - 12, from, title, taken, ...lines([praise.get(id) ?? '']));
    });
  }

  /** As in the menu: a bud for each thing that can be chosen, and the flower of the one that is going to be. */
  private sprouts(grow: Grow): void {
    const active = document.activeElement;
    this.buttons = ['#go', '#leave'].map((sel, i) => {
      const on = this.box.querySelector<HTMLElement>(sel)!,
        { x, y } = BUDS[i],
        bud = flowerOf(3, PINK, 4),
        open = flowerOf(8, PINK, 7);
      set(on, { x: x + 11, y });
      grow(bud, x - bud.width / 2, y - bud.height / 2, 0.24, 0.05);
      const flower = new Living(open);
      this.put(flower.el, x - open.width / 2, y - open.height / 2);
      if (on === active) flower.turn(true, 0.22, isCalm() ? 0 : 0.3 * GROWS);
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
/** Of the flower of each player, as they wear. */
const PETALS = [BLUE, GOLD, RAMPS.linen.slice(1), RAMPS.locust] as const;
