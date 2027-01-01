import { Pad, type PadButton } from './pads.ts';
import { Wheel, isWritten } from './wheel.ts';

/** What can have the focus. */
const THINGS = 'button, input, a[href]';
/** How much of its way a stick goes to be a press, and how much it comes back to be another. */
const PUSHED = 0.6,
  BACK = 0.4;
/** Seconds that it has to be held to go on by itself, between each two steps, and after how many of them it runs. */
const HELD = 0.4,
  EACH = 0.11,
  RUNS = 0.045,
  LONG = 10;
/** Looking for what is to one side, how much more it counts to be out of the way than to be far. */
const ASIDE = 3;

type Way = readonly [x: -1 | 0 | 1, y: -1 | 0 | 1];
const WAYS: readonly (readonly [PadButton, Way])[] = [
  [Pad.Up, [0, -1]],
  [Pad.Down, [0, 1]],
  [Pad.Left, [-1, 0]],
  [Pad.Right, [1, 0]],
];

const isRange = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'range';
/**
 * Where it is, for whoever goes to it: what a radio says is in its label, and the only button of the line of who to go as
 * is at the end of it.
 */
const faceOf = (el: Element): Element => el.closest(el.matches('[type="radio"]') ? 'label' : '#going') ?? el;

/**
 * Everything that is pressed outside a game, without a pointer. It moves the focus of the page, so what the menus do with
 * it, such as opening its flower, they do by themselves.
 */
export class Menus {
  readonly wheel = new Wheel();
  /** Also those that come later. */
  private readonly dialogs = document.getElementsByTagName('dialog');
  private readonly menu = document.querySelector<HTMLElement>('#menu')!;
  private way: Way | null = null;
  private wait = 0;
  private steps = 0;
  private isPushed = false;
  /** The page in which the stick was looked at the last time. */
  private over: HTMLElement | null = null;

  /** The last one that is open, or the menu. Null if there is neither. Nothing is made, because it is asked in each frame. */
  get page(): HTMLElement | null {
    for (let i = this.dialogs.length - 1; i >= 0; i--) if (this.dialogs[i].open) return this.dialogs[i];
    return this.menu.hidden ? null : this.menu;
  }

  /** What is going to be pressed, if it is of the page that is open. */
  get chosen(): HTMLElement | null {
    const el = document.activeElement;
    return el instanceof HTMLElement && el.matches(THINGS) && this.page?.contains(el) ? el : null;
  }
  private things(): HTMLElement[] {
    return [...(this.page?.querySelectorAll<HTMLElement>(THINGS) ?? [])].filter(
      (one) => !one.matches(':disabled') && faceOf(one).checkVisibility(),
    );
  }
  /** The first of them, if none has the focus. Whether it has been needed. */
  start(): boolean {
    if (this.chosen) return false;
    const things = this.things();
    (things.find((one) => one.matches('[autofocus]')) ?? things.at(0))?.focus();
    return true;
  }

  press(button: number): void {
    const way = WAYS.find(([one]) => one === button)?.[1];
    if (way) {
      this.hold(way);
      this.isPushed = false;
      return;
    }
    if (this.wheel.isOpen) return this.write(button);
    if (button === Pad.South) {
      if (this.start()) return;
      const { chosen } = this;
      if (isWritten(chosen)) this.wheel.open(chosen);
      else if (chosen?.id === 'join') this.join(chosen);
      else if (!isRange(chosen)) chosen?.click();
    } else if (button === Pad.East || button === Pad.Start) this.back(button === Pad.Start);
  }

  /** Without a code there is nowhere to go: it is written first. */
  private join(button: HTMLElement): void {
    const code = document.querySelector<HTMLInputElement>('#code')!;
    if (code.value.trim() !== '') return button.click();
    code.focus();
    this.wheel.open(code);
  }

  private write(button: number): void {
    const { wheel } = this;
    if (button === Pad.East) {
      if (!wheel.erase()) wheel.close();
      return;
    }
    if (button !== Pad.South && button !== Pad.Start) return;
    const isCode = this.chosen?.id === 'code';
    wheel.close();
    // What it says of a code that cannot be is said there.
    if (isCode) document.querySelector<HTMLElement>('#join')!.click();
  }

  /** `isStart`: it opens the menu of the game, so it only closes that one. */
  private back(isStart: boolean): void {
    const { page } = this;
    if (!(page instanceof HTMLDialogElement) || (isStart && page.id !== 'pause')) return;
    // Out of a room there is no way back: whoever wants to leave has it at hand, and has to press it.
    if (page.id === 'lobby') page.querySelector<HTMLElement>('#leave')!.focus();
    else page.close();
  }

  /** What was being written is left there, and nothing is being held any more. */
  leave(): void {
    this.wheel.close();
    this.way = null;
  }

  /**
   * In each frame, also while nobody chooses. A stick that was already to one side when a page opens, as that of somebody
   * who was running, chooses nothing there until it has gone back.
   */
  watch(x: number, y: number): void {
    const { page } = this;
    if (page !== this.over) {
      this.over = page;
      this.isPushed = true;
      this.way = null;
    }
    if (!this.isPushed || Math.max(Math.abs(x), Math.abs(y)) >= BACK) return;
    this.isPushed = false;
    this.way = null;
  }

  /** In each frame in which there is something to choose, after `watch`. `isDown`: of the cross. */
  step(dt: number, x: number, y: number, isDown: (button: PadButton) => boolean): void {
    if (!this.isPushed && Math.max(Math.abs(x), Math.abs(y)) > PUSHED) {
      this.isPushed = true;
      const isAcross = Math.abs(x) > Math.abs(y);
      this.hold(WAYS[isAcross ? (x < 0 ? 2 : 3) : y < 0 ? 0 : 1][1]);
    }
    if (!this.way) return;
    if (!this.isPushed) {
      let isHeld = false;
      for (let i = 0; i < WAYS.length; i++) if (WAYS[i][1] === this.way && isDown(WAYS[i][0])) isHeld = true;
      if (!isHeld) {
        this.way = null;
        return;
      }
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.steps++;
    this.wait += this.wheel.isOpen && this.steps > LONG ? RUNS : EACH;
    this.move(this.way);
  }

  private hold(way: Way): void {
    this.way = way;
    this.wait = HELD;
    this.steps = 0;
    this.move(way);
  }

  private move([x, y]: Way): void {
    const { wheel } = this;
    if (wheel.isOpen) {
      if (x === 0) wheel.turn(y > 0 ? 1 : -1);
      else wheel.go(x > 0 ? 1 : -1);
      return;
    }
    if (this.start()) return;
    const from = this.chosen!;
    if (x !== 0 && isRange(from)) {
      if (x > 0) from.stepUp();
      else from.stepDown();
      for (const type of ['input', 'change']) from.dispatchEvent(new Event(type, { bubbles: true }));
      return;
    }
    const near = this.beside(from, x, y);
    near?.focus();
    near?.scrollIntoView({ block: 'nearest' });
  }

  /** The closest thing to that side. What is nearly in line with it goes before what is closer. */
  private beside(from: HTMLElement, x: number, y: number): HTMLElement | null {
    const a = faceOf(from).getBoundingClientRect();
    let best: HTMLElement | null = null,
      least = Infinity;
    for (const one of this.things()) {
      if (one === from) continue;
      const b = faceOf(one).getBoundingClientRect();
      // From the edge of one to that of the other, and how far apart they are across it: nothing if they share a part.
      const along =
        x === 0 ? (y > 0 ? b.top - a.bottom : a.top - b.bottom) : x > 0 ? b.left - a.right : a.left - b.right;
      const across =
        x === 0
          ? Math.max(0, b.left - a.right, a.left - b.right) + Math.abs(b.left - a.left) * 0.01
          : Math.max(0, b.top - a.bottom, a.top - b.bottom);
      // Some touch each other, or overlap by a hair.
      if (along < -4) continue;
      const far = Math.max(0, along) + ASIDE * across;
      if (far < least) [best, least] = [one, far];
    }
    if (x !== 0) return best;
    // Whoever comes from above or below to some buttons gets to the one that goes on, and not to the one that leaves beside it.
    const row = best?.parentElement;
    return (
      this.things().find((one) => one.matches('[autofocus]') && one.parentElement === row && !row?.contains(from)) ??
      best
    );
  }
}
