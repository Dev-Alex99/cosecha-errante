import { carve } from './letters.ts';
import { Living } from './living.ts';
import { PALE, PINK, VINE } from './pieces.ts';

/** How large the letters may be, as a part of the window, and the pixels that each corner needs for what is read there. */
const HIGH = 0.095,
  WIDEST = 0.62,
  CORNER = 205;
const GROWS = 0.7,
  GOES = 0.4;

/** The largest words, which grow in the middle of the screen and go back. Whoever listens to the page hears the banner. */
export class Title {
  private shown: { word: string; living: Living } | null = null;
  private readonly box: HTMLElement;

  constructor(box: HTMLElement) {
    this.box = box;
  }

  /** The same word does not grow twice: only what goes with it changes. */
  show(word: string): void {
    if (this.shown?.word === word) return;
    const pixel = parseFloat(getComputedStyle(this.box).getPropertyValue('--px')) || 2;
    const wood = { tones: PALE, leaves: VINE, petals: PINK };
    const wide = Math.min(innerWidth * WIDEST, innerWidth - 2 * CORNER);
    const living = new Living(carve(word, wood, (innerHeight * HIGH) / pixel, wide / pixel));
    this.shown = { word, living };
    this.box.replaceChildren(living.el);
    this.box.classList.add('show');
    living.turn(true, GROWS);
  }
  hide(): void {
    this.shown?.living.turn(false, GOES);
    this.box.classList.remove('show');
    this.shown = null;
  }
}
