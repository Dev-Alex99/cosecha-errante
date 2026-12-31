import { HEART } from './entities/beast.ts';
import { MenuRoots, type Room, type Spot } from './growth/menu.ts';
import { $ } from './page.ts';
import { menuCenter, menuScale } from './render/framing.ts';

/** Each thing that hangs from the root, in the order in which it does. */
const HANGS = '#play button';
/** Of a window of 1280x720, in its pixels: see `--u`, in style.css. */
const NAME = { x: 76, y: 6, high: 70, wide: 500 },
  EDGE = { x: 66, over: 50 },
  BUD = 26,
  SHADE = 600;

/**
 * The menu, on what grows out of the beast. Returns what looks in every frame whether it still fits: the window, its
 * zoom or what there is to choose may have changed.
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
  };
  for (const type of ['pointerover', 'focusin']) menu.addEventListener(type, choose);

  /** Where each thing is, in the pixels of what grows. */
  function measure(px: number, unit: number, buttons: readonly HTMLElement[]): Room {
    const from = menu.getBoundingClientRect(),
      // Where the camera is going to be: at first it is still getting there.
      scale = menuScale(innerWidth, innerHeight),
      middle = menuCenter(innerWidth / scale);
    const spot = (left: number, top: number): Spot => ({ x: left / px, y: top / px });
    return {
      width: from.width / px,
      height: menu.scrollHeight / px,
      heart: spot(innerWidth / 2 - middle * scale, innerHeight / 2 + HEART * scale),
      name: {
        ...spot(NAME.x * unit, NAME.y * unit),
        high: (NAME.high * unit) / px,
        wide: (NAME.wide * unit) / px,
        rows: 2,
      },
      edge: spot(EDGE.x * unit, $('#play').getBoundingClientRect().top - from.top + menu.scrollTop - EDGE.over * unit),
      shade: (SHADE * unit) / px,
      buds: buttons.map((one) => {
        const { left, top, height } = one.getBoundingClientRect();
        return spot(left - from.left - BUD * unit, top - from.top + menu.scrollTop + height * 0.55);
      }),
    };
  }

  return () => {
    const buttons = things();
    const fits = `${innerWidth} ${innerHeight} ${buttons.length}`;
    if (fits === fitted) return;
    const again = fitted !== '';
    fitted = fits;
    const unit = Math.min(innerWidth / 1280, innerHeight / 720);
    // By halves, so that they do not come out uneven.
    const px = Math.max(1, Math.round(unit * 4) / 2);
    $('#roots').style.setProperty('--px', `${px}px`);
    menu.classList.toggle('carved', roots.grow(measure(px, unit, buttons), again));
    roots.choose(chosen, again ? 0 : 1.2);
  };
}
