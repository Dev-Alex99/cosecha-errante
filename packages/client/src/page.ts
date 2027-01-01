import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from './entities/screen.ts';
import { scatter } from './growth/bits.ts';
import { adorn } from './growth/living.ts';
import { play } from './sound/audio.ts';

/** Shows and sounds something of the interface, on whatever it is about. */
export function mark(moment: ScreenMoment, on?: HTMLElement): void {
  const { sound, motion, bits }: ScreenCard = SCREEN_CARDS[moment];
  play(sound);
  if (on && bits) adorn(() => scatter(on, bits));
  if (on && motion && motion !== 'css' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    on.animate(motion.frames, motion.ms);
}

/** What grows around a dialog that opens. Null until its code arrives, and then it is a window as long as it is open. */
let grow: ((dialog: HTMLDialogElement) => void) | null = null;
export const growDialogs = (how: typeof grow): void => void (grow = how);
export function openDialog(dialog: HTMLDialogElement): void {
  dialog.showModal();
  grow?.(dialog);
  mark('open', dialog);
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

/** Who puts words on the page. With a gamepad there are drawings among them: see pad/buttons.ts. */
let writer = (el: Element, text: string): void => void (el.textContent = text);
const plain = writer;
export const writeBy = (how: typeof writer | null): void => void (writer = how ?? plain);
export const write = (el: Element, text: string): void => writer(el, text);

/** What the styles of the interface are made of: see `:root`, in style.css. */
const MADE_OF = { '--unit': 1, '--px': 2, 'font-size': 19 } as const;
/** Whoever has measured something of the interface, or of its window, does it again. */
const measuring: (() => void)[] = [];
export const onSized = (again: () => void): void => void measuring.push(again);
/** All of it, that many times larger. With 1, as the styles say. Also when it is as before and the window is not. */
export function enlarge(by: number): void {
  const { style } = document.documentElement;
  for (const [name, size] of Object.entries(MADE_OF))
    if (by > 1) style.setProperty(name, `${size * by}px`);
    else style.removeProperty(name);
  for (const again of measuring) again();
}

export const OUTDATED = 'Hay una versión nueva del juego. Recarga la página.';

/**
 * The page does whatever else it had to do, and frames among it, and comes back. Not one in each frame, because a page
 * that nobody looks at has none, nor with a timer, which `pnpm ver` stops.
 */
export const turn = (): Promise<unknown> =>
  new Promise((resolve) => {
    waiting.push(resolve);
    turns ??= newTurns();
    turns.postMessage(null);
  });
/** One for all of them: thousands that were thrown away while the graphics card worked cost a frame, all at once. */
let turns: MessagePort | null = null;
const waiting: ((value: unknown) => void)[] = [];
function newTurns(): MessagePort {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => waiting.shift()?.(null);
  return port2;
}

/** As if somebody had pressed that key: whoever listens to it does what it has to, and it is written only once. */
export function typeKey(code: string, key = code): void {
  const on = document.activeElement ?? document.body;
  for (const kind of ['keydown', 'keyup'])
    on.dispatchEvent(new KeyboardEvent(kind, { code, key, bubbles: true, cancelable: true }));
}
