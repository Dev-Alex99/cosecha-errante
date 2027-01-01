import type { RosterEntry } from '@ce/shared';
import type { Assets, ClipName } from './art/atlas.ts';
import { PLAYER_COLORS } from './art/drawings.ts';
import { adorn } from './growth/living.ts';
import type { Room } from './growth/menu.ts';
import { Seats, type Face } from './growth/seats.ts';
import { Grown, type Look } from './grown.ts';
import { linkTo } from './lobby.ts';
import { topIn } from './menu.ts';
import { $, mark } from './page.ts';

/** In the pixels of a window of 1280x720: see `--u`, in style.css. */
const CODE = { x: 60, y: 0, high: 96, wide: 420 },
  WORDS = { x: 60, y: -6, high: 62, wide: 500 },
  OVER = 22,
  /** From the top of the name of a seat up to the middle of its flower. */
  FLOWER = 46;
const HANGS = '#difficulty label, #go',
  WRITTEN = 'p, li, label > *, legend, button';
const SOMEBODY: ClipName = 'player.restFront';

/** The farmer with the colour of that player, as they stand on the shell. */
function faceOf(assets: Pick<Assets, 'stamps'>, id: number): Face {
  const face = [];
  const tint = [1, 3, 5].map((i) => Number.parseInt(PLAYER_COLORS[id].slice(i, i + 2), 16) / 255);
  for (const layer of ['legs', 'body', 'team', 'mark'] as const) {
    const [stamp] = assets.stamps(SOMEBODY, layer);
    if (!stamp) continue;
    const { picture, left, top } = stamp;
    for (let i = 0; i < picture.data.length; i += 4) {
      if (picture.data[i + 3] < 128) continue;
      const color = [0, 1, 2].map((c) => Math.round(picture.data[i + c] * (layer === 'team' ? tint[c] : 1)));
      face.push({
        x: Math.round(left) + ((i / 4) % picture.width),
        y: Math.round(top) + Math.floor(i / 4 / picture.width),
        color: `#${color.map((n) => n.toString(16).padStart(2, '0')).join('')}`,
      });
    }
  }
  return face;
}

/** For whoever does not see the flowers: who has come in and who has gone, and nothing of those who were already there. */
export function newsOfRoom(before: readonly RosterEntry[], now: readonly RosterEntry[]): string {
  const without = (all: readonly RosterEntry[], some: readonly RosterEntry[]): string[] =>
    all.filter(({ id, name }) => !some.some((one) => one.id === id && one.name === name)).map((one) => one.name);
  return [
    ...without(before, now).map((name) => `Se ha ido ${name}.`),
    ...without(now, before).map((name) => `Ha entrado ${name}.`),
  ].join(' ');
}

/** What the room says. Alone it has no code, and nobody else comes. */
export interface Waiting {
  code: string;
  /** What is carved for whoever plays alone, a row for each one. */
  words: readonly string[];
  roster: readonly RosterEntry[];
}

/** Seconds that it says so. */
const COPIED = 1.6;
/** Copies what `text` says. If the browser does not let it, the link, which has the code, is marked to do it by hand. */
function copies(button: HTMLElement, text: () => string): void {
  const says = button.textContent;
  let back = 0;
  const say = (now: string): void => {
    button.textContent = now;
    clearTimeout(back);
    back = window.setTimeout(() => (button.textContent = says), COPIED * 1000);
  };
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text());
      say('Copiado');
      mark('copied', button);
    } catch {
      const range = document.createRange(),
        link = $('#lobbyLink');
      link.classList.add('wanted');
      range.selectNodeContents(link);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
      say('Cópialo a mano');
    }
  };
}

/** The room on what grows out of the beast, which is behind it as in the menu. */
export class RoomPage {
  private readonly box = $('#lobby');
  private readonly grown: Grown;
  private readonly seats: Seats;
  private readonly faces = new Map<number, Face>();
  private readonly assets: Pick<Assets, 'stamps'>;
  private waiting: Waiting | null = null;

  constructor(assets: Pick<Assets, 'stamps'>) {
    this.assets = assets;
    this.seats = new Seats($('#lobbySeats'));
    this.grown = new Grown(
      this.box,
      $('#lobbyRoots'),
      () => this.look(),
      (room) => this.sit(room),
    );
    copies($('#copyLink'), () => linkTo(this.waiting!.code));
    copies($('#copyCode'), () => this.waiting!.code);
    // Its flower opens when the server says so: it can be too late to choose.
    $('#difficulty').addEventListener('change', () => mark('bloom'));
  }

  /** With the window already open. */
  show(waiting: Waiting): void {
    const before = this.waiting,
      isNew = before === null;
    this.waiting = waiting;
    const news = before ? newsOfRoom(before.roster, waiting.roster) : '';
    // Whoever has just opened it hears the whole of it, and other changes take nothing away.
    if (isNew || news !== '') $('#lobbyNews').textContent = news;
    this.box.classList.toggle('shared', waiting.code !== '');
    this.box.style.setProperty('--rows', String(waiting.code ? 1 : waiting.words.length));
    this.grown.show();
  }

  /** The game has started, or it is no room any more: whatever is told there is told in a window. */
  hide(): void {
    if (!this.waiting) return;
    this.waiting = null;
    this.grown.hide();
    this.seats.leave();
    this.box.classList.remove('shared');
  }

  private hangs(): HTMLElement[] {
    return [...this.box.querySelectorAll<HTMLElement>(HANGS)].filter((one) => one.checkVisibility());
  }
  private names(): HTMLElement[] {
    return [...this.box.querySelectorAll<HTMLElement>('#seats li')];
  }

  private look(): Look {
    const { box } = this,
      { code, words } = this.waiting!,
      hangs = this.hangs(),
      [first] = this.names();
    return {
      name: code ? { ...CODE, words: [code] } : { ...WORDS, words },
      over: (unit) => (first ? topIn(box, first) - FLOWER * unit : topIn(box, $('#lobbyText')) - OVER * unit),
      hangs,
      written: box.querySelectorAll(WRITTEN),
      opens: (i) => hangs[i].id === 'go' || hangs[i].querySelector('input')?.checked === true,
    };
  }

  private sit({ edge }: Room): void {
    const px = Number.parseFloat(this.box.style.getPropertyValue('--px'));
    adorn(() =>
      this.seats.show(
        this.names().map((el, i) => {
          const id = this.waiting!.roster.at(i)?.id;
          return {
            // Where it is going to be, also while it moves.
            at: { x: Math.round((el.offsetLeft + el.offsetWidth / 2) / px), y: Math.round(edge.y) },
            who: id === undefined ? null : { id, face: this.faceOf(id) },
            name: el,
          };
        }),
        0.6,
      ),
    );
  }

  private faceOf(id: number): Face {
    const face = this.faces.get(id) ?? faceOf(this.assets, id);
    this.faces.set(id, face);
    return face;
  }
}
