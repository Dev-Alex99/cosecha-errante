import { Deed, type Chore, type CropKind, type Farm } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { still } from '../growth/living.ts';
import type { Icons } from '../icons.ts';
import { CHORES, boot, sling } from './icons.ts';
import type { Fingers, Zone } from './fingers.ts';
import { ringOf } from './ring.ts';

/** What the word under it says. What it is done with is in its drawing. */
const SAYS = {
  [Deed.Plant]: 'Plantar',
  [Deed.Water]: 'Regar',
  [Deed.Harvest]: 'Cosechar',
  [Deed.Feed]: 'Alimentar',
  [Deed.Give]: 'Entregar',
  [Deed.Eat]: 'Comer',
} as const;
type Done = keyof typeof SAYS;
/** `afar`: only who throws the food does it from there. Under the ice nothing is watered: it melts. */
const wordOf = ({ deed, afar, plot }: Chore, { plots }: Pick<Farm, 'plots'>): string =>
  afar ? 'Lanzar' : plots[plot]?.frozen ? 'Deshelar' : SAYS[deed as Done];

/** Of each button, in pixels of its drawing: two of the page each. */
const SIDES = { fire: 44, use: 36, interact: 32, dash: 30, pause: 24 } as const;
const ZONES = ['fire', 'use', 'interact', 'dash'] as const;
type Button = keyof typeof SIDES;

const urlOf = (side: number, lit: boolean): string => `url(${still(ringOf(side, lit)).toDataURL()})`;
/** Each of its pixels takes two of the page. */
function twice(picture: HTMLCanvasElement): HTMLCanvasElement {
  picture.style.width = `${picture.width * 2}px`;
  return picture;
}
function make(name: Button): HTMLElement {
  const el = document.createElement('div');
  el.className = 'round';
  el.style.setProperty('--side', `${SIDES[name] * 2}px`);
  el.style.setProperty('--ring', urlOf(SIDES[name], false));
  el.style.setProperty('--lit', urlOf(SIDES[name], true));
  return el;
}

/** The buttons under the right thumb, and what is seen of the one that walks. */
export class Board {
  readonly el = document.createElement('div');
  private readonly buttons: Readonly<Record<(typeof ZONES)[number], HTMLElement>>;
  private readonly word = document.createElement('b');
  private readonly units = document.createElement('b');
  private readonly crop = document.createElement('canvas');
  private readonly stick = document.createElement('div');
  private readonly bud = document.createElement('div');
  /** What each one says now, so that the page is only touched when that changes. */
  private says = '';
  private inHand: CropKind | null = null;
  private left = -1;
  private walks = false;
  private readonly held = new Set<Zone>();
  private readonly pictures = new Map<Done, HTMLCanvasElement>();
  private readonly icons: Icons;
  private readonly clipOf: (crop: CropKind) => ClipName;

  constructor(icons: Icons, clipOf: (crop: CropKind) => ClipName) {
    this.icons = icons;
    this.clipOf = clipOf;
    this.el.id = 'touch';
    // Whoever does not see the screen plays with the keys, and for them it says the same as the rest.
    this.el.ariaHidden = 'true';
    const [fire, use, interact, dash] = ZONES.map((zone) => {
      const el = make(zone);
      el.dataset.zone = zone;
      return el;
    });
    this.buttons = { fire, use, interact, dash };
    fire.append(twice(still(sling())));
    this.crop.width = this.crop.height = 16;
    use.append(twice(this.crop), this.units);
    dash.append(twice(still(boot())));
    for (const deed of Object.keys(CHORES).map(Number) as Done[]) this.pictures.set(deed, twice(still(CHORES[deed]())));
    interact.append(this.pictures.get(Deed.Plant)!, this.word);
    interact.classList.add('off');
    const pause = make('pause');
    pause.dataset.key = 'Escape';
    this.stick.className = 'stick';
    this.bud.className = 'bud';
    this.stick.append(this.bud);
    this.el.append(this.stick, fire, use, interact, dash, pause);
  }

  /** In each frame. */
  show(fingers: Fingers, crop: CropKind, farm: Pick<Farm, 'plots' | 'stock'>, chore: Chore | null): void {
    const units = farm.stock[crop];
    for (const zone of ZONES) {
      const has = fingers.has(zone);
      if (has === this.held.has(zone)) continue;
      if (has) this.held.add(zone);
      else this.held.delete(zone);
      this.buttons[zone].classList.toggle('held', has);
    }
    if (crop !== this.inHand) {
      this.inHand = crop;
      this.icons.paint(this.crop, this.clipOf(crop));
    }
    if (units !== this.left) {
      this.left = units;
      this.units.textContent = String(units);
      this.buttons.use.classList.toggle('off', units === 0);
    }
    const says = chore ? wordOf(chore, farm) : '';
    if (says !== this.says) this.offer(says, (chore?.deed ?? null) as Done | null);
    this.walk(fingers.walker);
  }

  /** With nothing to do it fades, and keeps its place and what it did last. */
  private offer(says: string, does: Done | null): void {
    const { interact } = this.buttons;
    this.says = says;
    interact.classList.toggle('off', does === null);
    this.word.textContent = says;
    // Of a harvest or of what the beast is given there is more to say: how much, and what it does.
    this.el.classList.toggle('plain', does === Deed.Plant || does === Deed.Water);
    if (does === null) return;
    interact.querySelector('canvas')?.remove();
    interact.prepend(this.pictures.get(does)!);
  }

  private walk(walker: Fingers['walker']): void {
    const walks = walker !== null;
    if (walks !== this.walks) this.stick.classList.toggle('on', (this.walks = walks));
    if (!walker) return;
    place(this.stick, walker.fromX, walker.fromY);
    place(this.bud, walker.x - walker.fromX, walker.y - walker.fromY);
  }
}

const places = new WeakMap<HTMLElement, { x: number; y: number }>();
function place(el: HTMLElement, x: number, y: number): void {
  let at = places.get(el);
  if (at?.x === x && at.y === y) return;
  if (!at) places.set(el, (at = { x, y }));
  at.x = x;
  at.y = y;
  el.style.translate = `${x}px ${y}px`;
}
