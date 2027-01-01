import { asleepFor } from '../asleep.ts';
import { carve } from './letters.ts';
import { cornerOf, Living, adorn } from './living.ts';
import { PALE, PINK, VINE } from './pieces.ts';

/** How large the letters may be, as a part of the window. */
const HIGH = 0.095,
  WIDEST = 0.62;
const GROWS = 0.7,
  GOES = 0.4;

/** The largest words, which grow in the middle of the screen and go back. Whoever listens to the page hears the banner. */
export class Title {
  private shown: { word: string; room: string; living: Living } | null = null;
  private readonly box: HTMLElement;

  constructor(box: HTMLElement) {
    this.box = box;
  }

  /** Whether it can be read there. The same word does not grow twice: in another window it only changes its size. */
  show(word: string): boolean {
    return adorn(() => this.grow(word)) === true;
  }
  private grow(word: string): boolean {
    const pixel = parseFloat(getComputedStyle(this.box).getPropertyValue('--px')) || 2,
      room = `${innerWidth} ${innerHeight} ${pixel}`,
      again = this.shown?.word === word;
    if (again && this.shown?.room === room) return true;
    const living = this.make(word, pixel);
    if (!living) return false;
    this.shown = { word, room, living };
    this.box.replaceChildren(living.el);
    this.box.classList.add('show');
    living.turn(true, again ? 0.01 : GROWS, again ? 0 : asleepFor() / 1000);
    return true;
  }
  private make(word: string, pixel: number): Living | null {
    const wide = Math.min(innerWidth * WIDEST, innerWidth - 2 * cornerOf(pixel));
    const wood = { tones: PALE, leaves: VINE, petals: PINK };
    const letters = carve(word, wood, (innerHeight * HIGH) / pixel, wide / pixel);
    return letters && new Living(letters);
  }
  hide(): void {
    this.shown?.living.turn(false, GOES);
    this.box.classList.remove('show');
    this.shown = null;
  }
  /** At once. */
  drop(): void {
    this.hide();
    this.box.replaceChildren();
  }
}
