import type { Grown } from './grown.ts';
import { trunkFromTheEdge, trunkOverWords } from './growth/edge.ts';
import { growStalk } from './growth/limbs.ts';
import { keyOf, type Action } from './input.ts';
import { topIn } from './menu.ts';
import { $, mark } from './page.ts';

/** What there is to read or to move: what hangs from the root in each one. All of them say their name in their `h2`. */
const PAGES: Readonly<Record<string, string>> = {
  // Its two buttons are beside each other: there is no room for one more line in a small window.
  '#story': 'p, form',
  '#keys': 'dl > div, button',
  '#volume': 'label, button',
  '#credits': 'li, button',
  '#pause': 'button',
};
/** In the pixels of a window of 1280x720: see `--u`, in style.css. */
const NAME = { x: 60, y: 10, high: 48, wide: 700 },
  OVER = 24,
  /** Behind the name of the story, which is the longest. */
  SHADE = 940;
const WRITTEN = 'p, dl > div, li, label, button, .map';
/** Seconds from each line of the story to the next one. */
const READS = 0.26;

/** What follows its first line, which is in the page for whoever opens it before this arrives. See docs/HISTORIA.md. */
const STORY = [
  'Cada una fue una bestia que anduvo hasta echar raíces. Encima vive un pueblo.',
  'La tuya se enfría. Por eso acompañas a otra que aún anda, a través de tres tierras.',
  'Come lo que plantas en su lomo. Lo que espera de más se cree bestia y se levanta.',
  'La última noche abrirá el corazón. Alguien lleva todo el viaje esperándolo.',
  'Si llega al amanecer, tendrás casa: una colina nueva, con lo que sabes levantar.',
];

/** The pages that are open, the last one over the others. Behind the first one, the menu or the game. */
const open: HTMLElement[] = [];

/** One of them. In the menu its root comes out of the heart, and over a game, out of the edge: the beast is far. */
class Leaf {
  private readonly box: HTMLDialogElement;
  private readonly hangs: string;
  private readonly grown: Grown;
  private chosen = 0;

  constructor(name: string, hangs: string, make: typeof Grown) {
    const box = $<HTMLDialogElement>(name),
      roots = document.createElement('div');
    Object.assign(roots, { className: 'roots', ariaHidden: 'true' });
    box.prepend(roots);
    box.classList.add('page');
    this.box = box;
    this.hangs = hangs;
    const isRead = name === '#story';
    this.grown = new make(box, roots, () => ({
      name: { ...NAME, words: [box.querySelector('h2')!.textContent] },
      over: (unit) => topIn(box, this.written()[0]) - OVER * unit,
      hangs: this.things(),
      written: this.written(),
      opens: (i) => isRead || i === this.chosen,
      each: isRead ? READS : 0,
      shade: isRead ? SHADE : 0,
    }));
    for (const type of ['pointerover', 'focusin']) box.addEventListener(type, (e) => this.choose(e));
    box.addEventListener('close', () => this.close());
    // It takes all of the window, so there is no outside of it to press.
    box.addEventListener('click', (e) => {
      if (e.target === box && box.getAttribute('closedby') === 'any') box.close();
    });
  }

  open(): void {
    const things = this.things(),
      isOver = !$('#menu').checkVisibility();
    // They come with the sound.
    for (const one of this.box.querySelectorAll<HTMLInputElement>('input[type=range]')) growStalk(one);
    this.chosen = things.findIndex((one) => one.contains(document.activeElement));
    this.grown.roots.trunk = isOver ? trunkFromTheEdge : trunkOverWords;
    const behind = open.at(-1) ?? $('#menu');
    behind.classList.add('away');
    open.push(this.box);
    this.grown.show();
  }

  private close(): void {
    const i = open.indexOf(this.box);
    if (i < 0) return;
    // When a game ends both close, in any order.
    open.splice(i, 1);
    this.box.classList.remove('away');
    (open.at(-1) ?? $('#menu')).classList.remove('away');
    this.grown.hide();
  }

  private choose({ target }: Event): void {
    const i = this.things().findIndex((one) => one.contains(target as Node));
    if (i < 0 || i === this.chosen || !this.things()[i].matches('label, button')) return;
    this.chosen = i;
    this.grown.fit();
    mark('bloom');
  }

  private seen(what: string): HTMLElement[] {
    return [...this.box.querySelectorAll<HTMLElement>(what)].filter((one) => one.checkVisibility());
  }
  /** One for each row: that of what is beside another thing would go through its words. */
  private things(): HTMLElement[] {
    return this.seen(this.hangs).filter((one, i, all) => i === 0 || one.offsetTop !== all[i - 1].offsetTop);
  }
  private written(): HTMLElement[] {
    return this.seen(WRITTEN);
  }
}

/** Returns what makes one of them grow, once it is open. `make` comes with the room, which does the same. */
export function growPages(make: typeof Grown): (dialog: HTMLDialogElement) => void {
  // Those of a gamepad, if it has come first, are already written.
  for (const keys of document.querySelectorAll<HTMLElement>('#keys dt[data-keys]')) {
    const names = keys.dataset.keys!.split(' ').map((action) => keyOf(action as Action));
    // There is one for each crop.
    const each = names.length > 1 ? names : names[0].split(/ (?=\d)/);
    keys.replaceChildren(...each.map((name) => Object.assign(document.createElement('kbd'), { textContent: name })));
  }
  const paragraphs = STORY.map((line) => Object.assign(document.createElement('p'), { textContent: line }));
  $('#story > p').after(...paragraphs);
  const all = new Map(Object.entries(PAGES).map(([name, hangs]) => [$(name), new Leaf(name, hangs, make)]));
  return (dialog) => all.get(dialog)?.open();
}
