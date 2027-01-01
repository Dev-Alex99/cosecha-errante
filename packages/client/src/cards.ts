import type { ClipName } from './art/atlas.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import type { BiomeId } from '@ce/shared';
import type { Bloom } from './growth/bloom.ts';
import type { Living } from './growth/living.ts';
import { printed, type Backdrop, type Peoples } from './growth/print.ts';
import { $, mark } from './page.ts';
import type { Icons } from './icons.ts';
import { KEYS, isKey, onNames } from './input.ts';

/**
 * For so many ms the key that chose a card does nothing else: pressed twice in a hurry, the second time it would change
 * the crop.
 */
const QUIET = 600;
/** Seconds that a land takes to come up behind its card. */
const RISES = 0.8;

/** The colour and the shape of somebody, as in the list of the team. */
function sayOf(id: number, name: string): HTMLElement {
  const say = document.createElement('i');
  say.role = 'img';
  say.ariaLabel = `La pide ${name}`;
  say.dataset.mark = String(id);
  say.style.setProperty('--c', PLAYER_COLORS[id]);
  return say;
}

/** One of the two sides of what gives something and takes something. */
function sideOf(name: 'gives' | 'takes', sign: string, says: string): HTMLElement {
  const side = document.createElement('span'),
    mark = document.createElement('i');
  side.className = name;
  mark.textContent = sign;
  side.append(mark, says);
  return side;
}

/** One of the things to choose from. */
export interface Card<Id> {
  id: Id;
  icon: ClipName;
  name: string;
  text: string;
  /** Next to its name, of those that nobody can have more of: that this one would be the last. */
  only?: string;
  /** What it takes away: then what it gives has its sign too, so that nobody needs the colours. */
  loses?: string;
  /** The part of the text that is left out where there is no room for all of it. */
  aside?: string;
  /** Whoever has asked for it, if it is something to agree on. Then choosing it does not give it yet. */
  votes?: readonly number[];
  /** The land that comes up behind it, with whoever waits there. */
  land?: { id: BiomeId; behind: Backdrop };
}

/** What there is to choose from about one thing. */
export interface Hand<Id> {
  /** Which thing. While one is open, none of another takes the place of what somebody is about to press. */
  key: string;
  /** What the choice is for, over its cards. */
  title: string;
  cards: readonly Card<Id>[];
}

interface Parts<Id> {
  icons: Icons;
  /** Whether what is pressed is for the game. */
  listens: () => boolean;
  /** What the choice is for, and who makes it, is a matter of whoever opens it. */
  onTake: (id: Id) => void;
  /** It has just appeared, or it is gone. */
  onChange: () => void;
  /** Who paints what there is in each land. Nobody until the map arrives. */
  peoples: () => Peoples | undefined;
  /** The name of whoever has asked for one. */
  nameOf: (id: number) => string;
}

/**
 * Some cards, to choose one while the game goes on. It is no dialog: whoever plays keeps walking and shooting with it
 * open, and only the keys of the crops are for it.
 */
export class Cards<Id> {
  /** The next one comes with the same key. */
  private hands: readonly Hand<Id>[] = [];
  /** The one that is open, or was the last. */
  private hand: Hand<Id> | null = null;
  private readonly box = $('#cards');
  private readonly buttons: HTMLButtonElement[];
  private blooms: readonly Bloom[] = [];
  private readonly votes: HTMLElement[] = [];
  private lands: readonly Living[] = [];
  private readonly parts: Parts<Id>;
  /** The last key that chose one, and until when it does nothing else, on the clock of the page. */
  private readonly spent = { choice: -1, until: 0 };

  constructor(parts: Parts<Id>) {
    this.parts = parts;
    this.buttons = KEYS.choose.map((_, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      // With the focus, the space bar would press it instead of dodging. Only its number and its picture take the mouse:
      // whoever shoots through the rest does not choose anything. See style.css.
      button.tabIndex = -1;
      button.onmousedown = (e) => e.preventDefault();
      button.onclick = () => {
        this.choose(i);
        // No key was pressed.
        this.spent.until = 0;
      };
      const key = document.createElement('kbd'),
        icon = document.createElement('canvas');
      key.textContent = String(i + 1);
      icon.width = icon.height = 20;
      const votes = document.createElement('span');
      votes.className = 'votes';
      this.votes.push(votes);
      button.append(key, icon, document.createElement('b'), document.createElement('small'), votes);
      return button;
    });
    this.box.append(...this.buttons);
    const hears = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || !parts.listens()) return;
      if (isKey('upgrade', e.code)) this.turn();
      if (!isKey('pause', e.code) || this.box.hidden) return;
      // The menu of the game opens with the next one: see pause.ts.
      e.preventDefault();
      this.close();
    };
    // Before the menu of the game, which was listening long before this arrived.
    addEventListener('keydown', hears, { capture: true });
    onNames(parts.onChange);
  }

  /** The flower of each card, which can arrive after them. */
  adorn(make: (i: number) => Bloom): void {
    this.blooms = this.buttons.map((button, i) => {
      const bloom = make(i);
      // Under who has asked for the card.
      button.insertBefore(bloom.el, this.votes[i]);
      if (!this.box.hidden) bloom.grow();
      return bloom;
    });
  }

  get open(): boolean {
    return !this.box.hidden;
  }

  /** What the key is for now: what it opens, or else what it closes. */
  get next(): string | null {
    if (!this.open) return this.hands.at(0)?.key ?? null;
    return this.after()?.key ?? this.hand!.key;
  }
  private after(): Hand<Id> | undefined {
    return this.hands[this.hands.findIndex(({ key }) => key === this.hand?.key) + 1];
  }

  /** What there is to choose from now, in the order in which the key opens it. If what is open is gone, it closes. */
  offer(hands: readonly Hand<Id>[]): void {
    this.hands = hands;
    if (!this.open) return;
    const same = hands.find(({ key }) => key === this.hand!.key);
    // They go away with what they said.
    if (!same) this.close();
    else {
      this.show(same);
      this.parts.onChange();
    }
  }

  private show(hand: Hand<Id>): void {
    this.hand = hand;
    this.box.ariaLabel = hand.title;
    this.box.dataset.hand = hand.key;
    // In a small window it is said next to the title, which leaves the cards a line lower.
    const limited = hand.cards.filter(({ only }) => only);
    const names = limited.map(({ name }) => name).join(', ');
    this.box.dataset.only = names && ` · ${names} ${limited[0].only}`;
    this.buttons.forEach((button, i) => {
      const card = hand.cards.at(i);
      button.hidden = !card;
      if (!card) return;
      const [, icon, name, text] = button.children;
      this.parts.icons.paint(icon as HTMLCanvasElement, card.icon);
      name.textContent = card.name;
      if (card.only) {
        const only = document.createElement('i');
        only.textContent = card.only;
        name.append(' ', only);
      }
      text.textContent = card.text;
      if (card.aside) {
        const extra = document.createElement('span');
        extra.textContent = card.aside;
        const [before, after] = card.text.split(card.aside);
        text.replaceChildren(before, extra, after);
      }
      if (card.loses) text.replaceChildren(sideOf('gives', '+', card.text), sideOf('takes', '−', card.loses));
      this.votes[i].replaceChildren(...(card.votes ?? []).map((id) => sayOf(id, this.parts.nameOf(id))));
    });
  }

  /** The key opens the first, then the next, and after the last one it closes. */
  private turn(): void {
    const hand = this.open ? this.after() : this.hands.at(0);
    if (!hand) {
      if (this.open) this.close();
      else mark('denied', $('#sap'));
      return;
    }
    this.show(hand);
    this.box.hidden = false;
    for (const bloom of this.blooms) bloom.grow();
    this.raise(hand);
    mark('open', this.box);
    this.parts.onChange();
  }

  /** Each land behind its card. */
  private raise({ cards }: Hand<Id>): void {
    const peoples = this.parts.peoples();
    for (const { el } of this.lands) el.remove();
    this.lands = cards.flatMap(({ land }, i) => {
      const picture = land === undefined || !peoples ? undefined : printed(land.id, land.behind, peoples);
      if (!picture) return [];
      picture.el.classList.add('land');
      this.buttons[i].append(picture.el);
      picture.sprout(RISES);
      return picture;
    });
  }

  close(): void {
    if (this.box.hidden) return;
    this.box.hidden = true;
    this.parts.onChange();
  }

  /** Whether that key was for them: also when there is no such card, so that it does nothing by accident. */
  choose(choice: number): boolean {
    if (this.box.hidden) return choice === this.spent.choice && performance.now() < this.spent.until;
    const card = this.hand!.cards.at(choice);
    if (!card) return true;
    Object.assign(this.spent, { choice, until: performance.now() + QUIET });
    const from = this.buttons[choice].children[1].getBoundingClientRect();
    mark('pick', this.buttons[choice].children[1] as HTMLElement);
    this.close();
    this.parts.onTake(card.id);
    if (!card.votes) this.fly(card.icon, from);
    // It moves the row, which would not be where the picture has to go.
    mark('take', $(card.votes ? '#council' : '#sap'));
    return true;
  }

  /**
   * The picture of the one that is chosen goes from its card to its place, after those already taken. What the line says
   * before them has to be already what it will say when it gets there.
   */
  private fly(clip: ClipName, from: DOMRect): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const row = $('#taken'),
      { right, top, height } = row.getBoundingClientRect();
    const gap = row.children.length > 0 ? parseFloat(getComputedStyle(row).columnGap) : 0;
    const picture = this.parts.icons.make(clip, 20);
    picture.className = 'flying';
    Object.assign(picture.style, { left: `${from.left}px`, top: `${from.top}px` });
    document.body.append(picture);
    // It shrinks to half its 40 px around its middle.
    const to = `translate(${right + gap + 10 - from.left - 20}px, ${top + height / 2 - from.top - 20}px) scale(0.5)`;
    picture
      .animate([{ transform: 'none' }, { transform: 'scale(1.5)', offset: 0.35 }, { transform: to }], {
        duration: 420,
        easing: 'ease-in-out',
      })
      .addEventListener('finish', () => picture.remove());
  }
}
