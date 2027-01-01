import { HEART } from './entities/beast.ts';
import { soon } from './growth/living.ts';
import { MenuRoots, type Room, type Spot } from './growth/menu.ts';
import { $, mark } from './page.ts';
import { MENU_MIDDLE, menuCenter, menuScale } from './render/framing.ts';

/** Each thing that hangs from the root, in the order in which it does. */
const HANGS = '#play button:not(.away)';
/** Of a window of 1280x720, in its pixels: see `--u`, in style.css. */
const NAME = { x: 60, y: -10, high: 70, wide: 500, words: ['Cosecha', 'Errante'] },
  EDGE = 66,
  OVER = 22,
  BUD = 26,
  SHADE = 600;
/** What can be read or written, and up to which part of the shadow it goes: past it, the land is seen through. */
const WRITTEN = '.lead, #play button, #play input, .row button',
  DEEP = 0.68;
/** The name in one row, which leaves the rest to the villages of whoever has some. */
const ROW = { x: 60, y: -4, high: 60, wide: 780, words: ['Cosecha Errante'] };

/** Something as large as the window that hangs from the root of the beast: the menu, or a room. */
export interface Page {
  box: HTMLElement;
  /** In the pixels of a window of 1280x720. */
  name: Room['name'];
  /** How far from the top of the page the root goes to the edge. */
  over: (unit: number) => number;
  hangs: readonly HTMLElement[];
  written: Iterable<Element>;
  /** How far the shadow goes at least, where the name is long. In the same pixels. */
  shade?: number;
  /** Seconds from the flower of one thing to the next one. */
  each?: number;
}

/** Pixels of the window for each one of a window of 1280x720. */
const unitOf = (): number => Math.min(innerWidth / 1280, innerHeight / 720);
/** How much one of what grows takes of the window. By halves, so that they do not come out uneven. */
export const pixelOf = (): number => Math.max(1, Math.round(unitOf() * 4) / 2);
/** From the top of what scrolls in that page. */
export const topIn = (box: HTMLElement, el: Element): number =>
  el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;

/** Where each thing of it is, in the pixels of what grows, whose size it says to style.css. */
export function measure({ box, name, over, hangs, written, shade = SHADE }: Page): Room {
  const unit = unitOf(),
    px = pixelOf();
  box.style.setProperty('--px', `${px}px`);
  const from = box.getBoundingClientRect(),
    // Where the camera is going to be: at first it is still getting there.
    scale = menuScale(innerWidth, innerHeight),
    middle = menuCenter(innerWidth / scale);
  const farthest = Math.max(...Array.from(written, (one) => one.getBoundingClientRect().right));
  // Where something is that still moves has some noise at its end, and it would be another page each time.
  const exact = (n: number): number => Math.round((n / px) * 1024) / 1024;
  const spot = (left: number, top: number): Spot => ({ x: exact(left), y: exact(top) });
  return {
    width: from.width / px,
    height: box.scrollHeight / px,
    heart: spot(innerWidth / 2 - middle * scale, innerHeight / 2 + (HEART - MENU_MIDDLE) * scale),
    unit: scale / px,
    name: {
      ...spot(name.x * unit, name.y * unit),
      high: (name.high * unit) / px,
      wide: (name.wide * unit) / px,
      words: name.words,
    },
    edge: spot(EDGE * unit, over(unit)),
    clear: exact(farthest - from.left),
    shade: exact(Math.max(shade * unit, (farthest - from.left) / DEEP)),
    buds: hangs.map((one) => {
      const { left, height } = one.getBoundingClientRect();
      return spot(left - from.left - BUD * unit, topIn(box, one) + height * 0.55);
    }),
  };
}

/**
 * The menu, on what grows out of the beast. Returns what looks in every frame whether it still fits: the window, its
 * zoom, what there is to choose or the notice over it may have changed. When a game takes its place, it goes back.
 */
export function setUpMenu(): () => void {
  const menu = $('#menu'),
    roots = new MenuRoots($('#roots'));
  let fitted = '',
    chosen = 0;
  const things = (): HTMLElement[] => [...menu.querySelectorAll<HTMLElement>(HANGS)];
  const open = (): void => roots.open((i) => i === chosen);
  const choose = (e: Event): void => {
    const on = (e.target as Element).closest(HANGS),
      i = things().findIndex((one) => one === on);
    if (i < 0 || i === chosen) return;
    chosen = i;
    open();
    mark('bloom');
  };
  for (const type of ['pointerover', 'focusin']) menu.addEventListener(type, choose);

  return () => {
    // Another page may be over it.
    if (menu.hidden || menu.classList.contains('away')) {
      if (fitted !== '') roots.leave();
      fitted = '';
      return;
    }
    const hangs = things();
    const fits = `${innerWidth} ${innerHeight} ${hangs.length}`;
    if (fits === fitted) return;
    const again = fitted !== '';
    fitted = fits;
    const short = menu.classList.contains('short');
    const room = measure({
      box: menu,
      name: short ? ROW : NAME,
      over: (unit) => topIn(menu, $(short ? '#play' : '#menu .lead')) - OVER * unit,
      hangs,
      written: menu.querySelectorAll(WRITTEN),
    });
    menu.classList.toggle('carved', roots.grow(room, again));
    soon(open);
  };
}
