import { HEART } from './entities/beast.ts';
import { MenuRoots, type Room, type Spot } from './growth/menu.ts';
import { $, mark } from './page.ts';
import { MENU_MIDDLE, menuCenter, menuScale } from './render/framing.ts';

/** Each thing that hangs from the root, in the order in which it does. */
const HANGS = '#play button:not(.away)';
/** Of a window of 1280x720, in its pixels: see `--u`, in style.css. */
const NAME = { x: 60, y: -10, high: 70, wide: 500 },
  EDGE = { x: 66, over: 22 },
  BUD = 26,
  SHADE = 600;
/** What can be read or written, and up to which part of the shadow it goes: past it, the land is seen through. */
const WRITTEN = '.lead, #play button, #play input, .row button',
  DEEP = 0.68;
/** The name in one row, which leaves the rest to the villages of whoever has some. */
const ROW = { x: 60, y: -4, high: 60, wide: 780 };

/**
 * The menu, on what grows out of the beast. Returns what looks in every frame whether it still fits: the window, its
 * zoom, what there is to choose or the notice over it may have changed.
 */
export function setUpMenu(): () => void {
  const menu = $('#menu'),
    roots = new MenuRoots($('#roots'));
  let fitted = '',
    chosen = 0;
  const things = (): HTMLElement[] => [...menu.querySelectorAll<HTMLElement>(HANGS)];
  const choose = (e: Event): void => {
    const on = (e.target as Element).closest(HANGS),
      i = things().findIndex((one) => one === on);
    if (i < 0 || i === chosen) return;
    chosen = i;
    roots.choose(i);
    mark('bloom');
  };
  for (const type of ['pointerover', 'focusin']) menu.addEventListener(type, choose);

  /** Where each thing is, in the pixels of what grows. */
  function measure(px: number, unit: number, buttons: readonly HTMLElement[], short: boolean): Room {
    const from = menu.getBoundingClientRect(),
      // Where the camera is going to be: at first it is still getting there.
      scale = menuScale(innerWidth, innerHeight),
      middle = menuCenter(innerWidth / scale);
    const name = short ? ROW : NAME;
    const farthest = Math.max(...[...menu.querySelectorAll(WRITTEN)].map((one) => one.getBoundingClientRect().right));
    const spot = (left: number, top: number): Spot => ({ x: left / px, y: top / px });
    return {
      width: from.width / px,
      height: menu.scrollHeight / px,
      heart: spot(innerWidth / 2 - middle * scale, innerHeight / 2 + (HEART - MENU_MIDDLE) * scale),
      name: {
        ...spot(name.x * unit, name.y * unit),
        high: (name.high * unit) / px,
        wide: (name.wide * unit) / px,
        rows: short ? 1 : 2,
      },
      edge: spot(
        EDGE.x * unit,
        $(short ? '#play' : '#menu .lead').getBoundingClientRect().top - from.top + menu.scrollTop - EDGE.over * unit,
      ),
      clear: (farthest - from.left) / px,
      shade: Math.max(SHADE * unit, (farthest - from.left) / DEEP) / px,
      buds: buttons.map((one) => {
        const { left, top, height } = one.getBoundingClientRect();
        return spot(left - from.left - BUD * unit, top - from.top + menu.scrollTop + height * 0.55);
      }),
    };
  }

  return () => {
    const buttons = things();
    const fits = `${innerWidth} ${innerHeight} ${buttons.length} ${$('#needsMouse').hidden}`;
    if (fits === fitted) return;
    const again = fitted !== '';
    fitted = fits;
    const unit = Math.min(innerWidth / 1280, innerHeight / 720);
    // By halves, so that they do not come out uneven.
    const short = $('#latest').children.length > 0;
    menu.classList.toggle('short', short);
    const px = Math.max(1, Math.round(unit * 4) / 2);
    $('#roots').style.setProperty('--px', `${px}px`);
    menu.classList.toggle('carved', roots.grow(measure(px, unit, buttons, short), again));
    roots.choose(chosen, again ? 0 : 1.2);
  };
}
