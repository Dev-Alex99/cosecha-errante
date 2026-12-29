import type { ClipName } from './art/atlas.ts';
import { $, mark } from './hud.ts';
import type { Icons } from './icons.ts';
import { KEYS, isKey } from './input.ts';

/** One of the things to choose from. */
export interface Card<Id> {
  id: Id;
  icon: ClipName;
  name: string;
  text: string;
}

interface Parts<Id> {
  icons: Icons;
  /** Whether what is pressed is for the game. */
  listens: () => boolean;
  /** What the choice is for, and who makes it, is a matter of whoever opens it. */
  onTake: (id: Id) => void;
  /** It has just appeared, or it is gone. */
  onChange: () => void;
}

/**
 * Some cards, to choose one while the game goes on. It is no dialog: whoever plays keeps walking and shooting with it
 * open, and only the keys of the crops are for it.
 */
export class Cards<Id> {
  private cards: readonly Card<Id>[] = [];
  private readonly box = $('#cards');
  private readonly buttons: HTMLButtonElement[];
  private readonly parts: Parts<Id>;

  constructor(parts: Parts<Id>) {
    this.parts = parts;
    this.buttons = KEYS.choose.map((_, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      // With the focus, the space bar would press it instead of dodging.
      button.tabIndex = -1;
      button.onmousedown = (e) => e.preventDefault();
      button.onclick = () => this.choose(i);
      const key = document.createElement('kbd'),
        icon = document.createElement('canvas');
      key.textContent = String(i + 1);
      icon.width = icon.height = 20;
      button.append(key, icon, document.createElement('b'), document.createElement('small'));
      return button;
    });
    this.box.append(...this.buttons);
    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || !parts.listens()) return;
      if (isKey('upgrade', e.code)) this.toggle();
      if (!isKey('pause', e.code) || this.box.hidden) return;
      // The menu of the game opens with the next one: see pause.ts.
      e.preventDefault();
      this.close();
    });
  }

  /** What there is to choose from now. With nothing, it closes. */
  offer(cards: readonly Card<Id>[]): void {
    this.cards = cards;
    this.buttons.forEach((button, i) => {
      const card = cards.at(i);
      button.hidden = !card;
      if (!card) return;
      const [, icon, name, text] = button.children;
      this.parts.icons.paint(icon as HTMLCanvasElement, card.icon);
      name.textContent = card.name;
      text.textContent = card.text;
    });
    if (cards.length === 0) this.close();
    else this.parts.onChange();
  }

  private toggle(): void {
    if (!this.box.hidden) {
      this.close();
      return;
    }
    if (this.cards.length === 0) {
      mark('denied', $('#sap'));
      return;
    }
    this.box.hidden = false;
    mark('open', this.box);
    this.parts.onChange();
  }

  close(): void {
    if (this.box.hidden) return;
    this.box.hidden = true;
    this.parts.onChange();
  }

  /** Whether that key was for them: also when there is no such card, so that it does nothing by accident. */
  choose(choice: number): boolean {
    if (this.box.hidden) return false;
    const card = this.cards.at(choice);
    if (!card) return true;
    mark('take', $('#sap'));
    this.close();
    this.parts.onTake(card.id);
    return true;
  }
}
