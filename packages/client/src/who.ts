import {
  Feat,
  Guest,
  hatsOf,
  isHosted,
  type FeatId,
  type GameCommand,
  type GuestId,
  type RosterEntry,
  type RunState,
} from '@ce/shared';
import type { Assets } from './art/atlas.ts';
import { RAMPS } from './art/palette.ts';
import { HATS, wornBy } from './entities/worn.ts';
import { faceOf, type Dress, type Face } from './face.ts';
import { toPixel } from './growth/brush.ts';
import { HUNG, budOf, trunkOfWho } from './growth/hats.ts';
import { adorn, pixelsOf } from './growth/living.ts';
import type { Grown } from './grown.ts';
import { pixelOf, topIn } from './menu.ts';
import { $, mark } from './page.ts';
import type { Code } from './code.ts';
import type { RoomPage } from './room.ts';
import { ofTab } from './storage.ts';
import { HAT_ASKS, PLAIN_HAT, TOLD, goesAs } from './who-texts.ts';

// Who each player goes as and what they have on their head, for whoever has an inn. Each one chooses their own, and there
// can be two of the same: nobody is left without theirs because somebody else was faster. The room says it in a line, and
// there is a page to choose.

/** What can be looked at, or chosen. */
type Thing = { guest: GuestId } | { hat: FeatId | null };

/** What the page has to choose from. Null without an inn, or for whoever has no seat yet. */
export function choicesOf(run: RunState, me: number, roster: readonly RosterEntry[]) {
  const mine = run.players.find(({ id }) => id === me),
    hosted = Object.values(Guest).filter((guest) => isHosted(guest, run.village));
  if (!mine || hosted.length < 2) return null;
  const won = hatsOf(run.village),
    nameOf = (id: number): string[] => roster.flatMap((one) => (one.id === id ? one.name : []));
  return {
    guest: mine.guest,
    hat: mine.hat,
    guests: hosted.map((guest) => ({
      guest,
      // A journey under way goes on with whoever set off.
      isFree: !run.resumes || guest === mine.guest,
      others: run.players.flatMap((one) => (one.id !== me && one.guest === guest ? nameOf(one.id) : [])).join(', '),
    })),
    hats: hatsToSee(run, won),
  };
}
/** All of them from when they can be worn, also those that the group has not won yet. */
function hatsToSee(run: RunState, won: readonly FeatId[]): { hat: FeatId | null; isWon: boolean }[] {
  if (!isHosted(Guest.Goatherd, run.village)) return [];
  return [{ hat: null, isWon: true }, ...Object.values(Feat).map((hat) => ({ hat, isWon: won.includes(hat) }))];
}
type Choices = NonNullable<ReturnType<typeof choicesOf>>;

/** Of the picture of somebody whole, and of a head, and where their feet are in each one. */
const WHOLE = { width: 40, height: 40, x: 18, y: 37 },
  HEAD = { ...HUNG, x: 15, y: 42 };
/** Only its shape: of a hat that the group has not won. */
const SHADOW = RAMPS.basalt[2];
/** Milliseconds until it looks again for the drawings that had not arrived. */
const LOOKS_AGAIN = 400;
/** What this tab chose last: whoever goes back to the menu and comes in again is somebody new for the game. */
const CHOSEN = { guest: 'ce:guest', hat: 'ce:hat' };
/** In two rows: the guests go beside it. In the pixels of a window of 1280x720: see `--u`, in style.css. */
const NAME = { x: 60, y: 6, high: 60, wide: 300 },
  OVER = 14;
/** Over their flower, for the tallest hat. */
const OVER_IT = 10;

function el<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, name = '', text = ''): HTMLElementTagNameMap[Tag] {
  const one = document.createElement(tag);
  one.className = name;
  one.textContent = text;
  return one;
}
function paint(on: HTMLCanvasElement, face: Face, { x: fx, y: fy }: { x: number; y: number }): void {
  const image = new ImageData(on.width, on.height),
    pixels = new Uint32Array(image.data.buffer);
  for (const { x, y, color } of face)
    if (x + fx >= 0 && x + fx < on.width && y + fy >= 0 && y + fy < on.height)
      pixels[(y + fy) * on.width + x + fx] = toPixel(color);
  on.getContext('2d')!.putImageData(image, 0, 0);
}
function picture({ width, height }: { width: number; height: number }): HTMLCanvasElement {
  const one = Object.assign(document.createElement('canvas'), { width, height, ariaHidden: 'true' });
  one.style.setProperty('--w', String(width));
  one.style.setProperty('--h', String(height));
  return one;
}

interface Option {
  thing: Thing;
  label: HTMLElement;
  radio: HTMLInputElement;
  canvas: HTMLCanvasElement;
  others: HTMLElement;
  isWon: boolean;
}

interface Lent {
  assets: Pick<Assets, 'stamps'>;
  send: (command: GameCommand) => void;
  /** Null until it arrives. */
  room: () => RoomPage | null;
  /** What grows around the page comes with the room. Until then it is a window. */
  roomComes: Promise<Code['room']>;
}

export class Who {
  private readonly lent: Lent;
  /** The line of the room. */
  private readonly line = el('div');
  private readonly says = el('b');
  private readonly does = el('p');
  private readonly small = picture(WHOLE);
  /** The page. */
  private readonly page = el('dialog', 'page');
  private readonly roots = el('div', 'roots');
  private readonly big = picture({ width: 53, height: 53 + OVER_IT });
  private readonly caption = el('figcaption');
  private readonly guests = el('fieldset');
  private readonly told = el('div', 'says');
  private readonly hats = el('fieldset');
  private readonly asks = el('p', 'asks');
  private options: Option[] = [];
  private grown: Grown | null = null;
  private flowerOf: Code['room']['flowerOf'] | null = null;

  private choices: Choices | null = null;
  private me = -1;
  private name = '';
  /** What the pointer or the focus is on. */
  private pointed: Thing | null = null;
  /** Until it looks again for what is missing in the seats, and in the line and the page: each one on its own. */
  private seats: ReturnType<typeof setTimeout> | undefined;
  private pictures: ReturnType<typeof setTimeout> | undefined;
  /** What was asked for in this tab before, until it has been asked for again. */
  private hasAsked = false;
  /** Of the others too: the seats show what each one has on. */
  private dresses = new Map<number, { key: string; face: Face }>();
  private painted = '';

  constructor(lent: Lent) {
    this.lent = lent;
    this.makeLine();
    this.makePage();
    void lent.roomComes.then(({ Grown, flowerOf }) => {
      this.flowerOf = flowerOf;
      this.grown = new Grown(this.page, this.roots, () => this.look());
      this.grown.roots.trunk = (room) => {
        const px = pixelOf();
        const hangs = this.hats.checkVisibility()
          ? { y: (topIn(this.page, this.hats) + 2) / px, ends: this.hats.getBoundingClientRect().right / px }
          : null;
        return trunkOfWho(room, hangs);
      };
      this.painted = '';
      this.paint();
      if (this.page.open) this.grown.show();
    });
  }

  private makeLine(): void {
    const { line, says, does, small } = this;
    line.id = 'going';
    line.hidden = true;
    const open = el('button', 'quiet', 'Cambiar');
    Object.assign(open, { type: 'button', id: 'whoOpen' });
    const head = el('p');
    head.append(says, ' ', open);
    line.append(head, does);
    open.onclick = small.onclick = () => this.open();
    $('#difficulty').before(line);
    // Also on their own flower.
    $('#seats').addEventListener('click', (e) => {
      if (!line.hidden && (e.target as Element).closest('li.mine')) this.open();
    });
  }

  private makePage(): void {
    const { page, guests, hats, asks, told, roots } = this;
    page.id = 'who';
    page.setAttribute('closedby', 'any');
    page.setAttribute('aria-labelledby', 'whoTitle');
    roots.ariaHidden = 'true';
    const title = el('h2', '', 'Quién eres'),
      figure = el('figure'),
      form = el('form'),
      done = el('button', '', 'Listo');
    title.id = 'whoTitle';
    done.autofocus = true;
    form.method = 'dialog';
    form.append(done);
    figure.append(this.big, this.caption);
    guests.append(el('legend', 'heard', 'Con quién vas'));
    hats.append(el('legend', 'heard', 'Qué llevas en la cabeza'));
    hats.id = 'whoHats';
    guests.id = 'whoGuests';
    told.role = asks.role = 'status';
    page.append(roots, title, figure, guests, told, hats, asks, form);
    $('#lobby').after(page);

    // Not `pointerover`: the page also opens under a pointer that is still, and nobody has pointed at whoever is there.
    for (const type of ['pointermove', 'pointerdown', 'focusin'])
      page.addEventListener(type, ({ target }) => {
        const on = this.options.find(({ label }) => label.contains(target as Node));
        this.point(on?.thing ?? null);
      });
    for (const type of ['pointerleave', 'focusout']) page.addEventListener(type, () => this.point(null));
    page.addEventListener('close', () => {
      this.pointed = null;
      this.grown?.hide();
      $('#lobby').classList.remove('away');
    });
    page.addEventListener('click', ({ target }) => {
      if (target === page) page.close();
    });
    // Somebody has set off, or there is no room any more.
    $('#lobby').addEventListener('close', () => page.close());
  }

  private open(): void {
    if (!this.choices || this.page.open) return;
    this.tell();
    this.page.showModal();
    $('#lobby').classList.add('away');
    this.grown?.show();
    mark('open', this.page);
    this.painted = '';
    this.paint();
  }

  private look(): ReturnType<ConstructorParameters<typeof Grown>[2]> {
    const { page } = this,
      px = pixelOf();
    // Each pixel of a picture takes as many of the window as the next one.
    page.style.setProperty('--one', String(Math.max(1, Math.round(px * 1.5))));
    page.style.setProperty('--big', String(Math.max(2, Math.floor(px * 2.5))));
    return {
      name: { ...NAME, words: ['Quién', 'eres'] },
      over: (unit) => topIn(page, page.querySelector('figure')!) - OVER * unit,
      hangs: [page.querySelector<HTMLElement>('form button')!],
      written: page.querySelectorAll('figure, label, .says p, .asks'),
      opens: () => true,
    };
  }

  /** `isOpen`: whether it can be chosen now. */
  show(run: RunState, me: number, roster: readonly RosterEntry[], isOpen = true): void {
    const before = this.choices;
    this.choices = choicesOf(run, me, roster);
    this.me = me;
    this.name = roster.find(({ id }) => id === me)?.name ?? '';
    this.line.hidden = !this.choices;
    [...$('#seats').children].forEach((li, i) =>
      li.classList.toggle('mine', !!this.choices && roster.at(i)?.id === me),
    );
    this.dress(run);
    if (!this.choices) return this.page.close();
    // Without an inn there is no picture of anybody in the room.
    if (!this.small.isConnected) this.line.prepend(this.small);
    const { guest, hat, guests, hats } = this.choices;
    if (before && (before.guest !== guest || before.hat !== hat)) mark('bloom');
    if (isOpen && !this.hasAsked) this.askAgain();
    const known = (all: Choices | null): string => JSON.stringify([all?.guests.map((one) => one.guest), all?.hats]);
    if (known(before) !== known(this.choices)) this.fill();
    this.hats.hidden = this.asks.hidden = hats.length === 0;
    this.says.textContent = goesAs(guest);
    const { gives, takes } = TOLD[guest];
    this.does.textContent = gives ? `+ ${gives} − ${takes}` : takes;
    for (const { thing, others, radio } of this.options)
      if ('guest' in thing) {
        const one = guests.find((other) => other.guest === thing.guest)!;
        others.textContent = one.others;
        radio.disabled = !one.isFree;
      }
    this.tell();
    this.paint();
  }

  /** What this tab had chosen, for whoever comes in again with nothing on. */
  private askAgain(): void {
    this.hasAsked = true;
    const { guest, hat, guests, hats } = this.choices!,
      wanted = ofTab.read(CHOSEN.guest),
      worn = ofTab.read(CHOSEN.hat);
    const before = guests.find((one) => String(one.guest) === wanted && one.isFree)?.guest;
    if (guest === Guest.Usual && before !== undefined && before !== guest)
      this.lent.send({ t: 'guest', guest: before });
    const had = hats.find((one) => one.isWon && String(one.hat) === worn)?.hat ?? null;
    if (hat === null && had !== null) this.lent.send({ t: 'hat', hat: had });
  }

  private fill(): void {
    for (const { label } of this.options) label.remove();
    const { guests, hats } = this.choices!;
    this.options = [
      ...guests.map(({ guest }) => this.option({ guest }, TOLD[guest].name, true)),
      ...hats.map(({ hat, isWon }) => this.option({ hat }, hat === null ? PLAIN_HAT : HATS[hat].name, isWon)),
    ];
    this.painted = '';
  }

  private option(thing: Thing, text: string, isWon: boolean): Option {
    const isGuest = 'guest' in thing,
      label = el('label', isWon ? '' : 'closed'),
      radio = el('input'),
      canvas = picture(isGuest ? WHOLE : HEAD),
      others = el('i');
    Object.assign(radio, { type: 'radio', name: isGuest ? 'guest' : 'hat' });
    // It can be looked at, which is how anybody knows what it asks for.
    if (!isWon) radio.setAttribute('aria-disabled', 'true');
    radio.addEventListener('change', () => {
      // As with the difficulty: only the server knows whether it could still be changed.
      this.tell();
      if (!isWon) return;
      if ('guest' in thing) ofTab.write(CHOSEN.guest, String(thing.guest));
      else ofTab.write(CHOSEN.hat, String(thing.hat));
      this.lent.send('guest' in thing ? { t: 'guest', ...thing } : { t: 'hat', ...thing });
    });
    label.append(radio, canvas, el('b', isGuest ? '' : 'heard', text), others);
    (isGuest ? this.guests : this.hats).append(label);
    return { thing, label, radio, canvas, others, isWon };
  }

  private point(thing: Thing | null): void {
    if (JSON.stringify(thing) === JSON.stringify(this.pointed)) return;
    this.pointed = thing;
    this.tell();
    this.paint();
  }

  /** What is marked, and what is said of whatever is pointed at, or else of what is chosen. */
  private tell(): void {
    if (!this.choices) return;
    const { guest, hat, hats } = this.choices,
      { pointed } = this;
    for (const { thing, radio } of this.options)
      radio.checked = 'guest' in thing ? thing.guest === guest : thing.hat === hat;
    const seen = pointed && 'guest' in pointed ? pointed.guest : guest,
      worn = pointed && 'hat' in pointed ? pointed.hat : hat,
      { name, gives, takes } = TOLD[seen];
    this.caption.textContent = this.name;
    this.told.replaceChildren(
      el('b', '', name),
      ...(gives ? [el('p', 'gives', `+ ${gives}`), el('p', 'takes', `− ${takes}`)] : [el('p', 'takes', takes)]),
    );
    const isWon = hats.some((one) => one.hat === worn && one.isWon);
    this.asks.replaceChildren(
      el('b', '', worn === null ? PLAIN_HAT : HATS[worn].name),
      worn === null || isWon ? '' : ` Florece cuando ${HAT_ASKS[worn]}.`,
    );
  }

  /** What each one has on, for their seats. */
  private dress(run: RunState): void {
    clearTimeout(this.seats);
    let isNew = false,
      isAll = true;
    for (const { id, guest, hat } of run.players) {
      const worn = wornBy({ guest, hat, upgrades: [] }),
        { face, isWhole } = faceOf(this.lent.assets, id, worn),
        key = `${guest} ${hat} ${isWhole}`;
      isAll &&= isWhole;
      if (this.dresses.get(id)?.key === key) continue;
      this.dresses.set(id, { key, face });
      isNew = true;
    }
    if (isNew) this.lent.room()?.dress((id) => this.dresses.get(id)?.face ?? faceOf(this.lent.assets, id).face);
    // The next news of the journey do it before.
    if (!isAll) this.seats = setTimeout(() => this.dress(run), LOOKS_AGAIN);
  }

  private paint(): void {
    if (!this.choices) return;
    const { guest, hat, hats } = this.choices,
      { pointed, me } = this;
    const want: Dress = {
      guest: pointed && 'guest' in pointed ? pointed.guest : guest,
      hat: pointed && 'hat' in pointed ? pointed.hat : hat,
    };
    const key = JSON.stringify([want, guest, hat, me, this.page.open]);
    if (key === this.painted) return;
    let isWhole = true;
    const look = (dress: Dress, isWon = true): Face => {
      const seen = faceOf(this.lent.assets, me, wornBy({ ...dress, upgrades: [] }), isWon ? undefined : SHADOW);
      isWhole &&= seen.isWhole;
      return seen.face;
    };
    paint(this.small, look({ guest, hat }), WHOLE);
    if (this.page.open) {
      const face = look(want, want.hat === null || hats.some((one) => one.hat === want.hat && one.isWon));
      const flower = this.flowerOf && adorn(() => pixelsOf(this.flowerOf!({ id: me, face }, OVER_IT)));
      if (flower) this.big.getContext('2d')!.putImageData(flower, 0, 0);
      else paint(this.big, face, { x: 26, y: 39 + OVER_IT });
      // The others only change with the page, and what is pointed at does not repaint them.
      if (this.painted === '')
        for (const { thing, canvas, isWon } of this.options)
          if ('guest' in thing) paint(canvas, look({ guest: thing.guest, hat: null }), WHOLE);
          else if (isWon) paint(canvas, look({ guest: Guest.Usual, hat: thing.hat }), HEAD);
          else canvas.getContext('2d')!.putImageData(pixelsOf(budOf(thing.hat!)), 0, 0);
    }
    this.painted = key;
    clearTimeout(this.pictures);
    if (isWhole) return;
    this.pictures = setTimeout(() => {
      this.painted = '';
      this.paint();
    }, LOOKS_AGAIN);
  }
}
