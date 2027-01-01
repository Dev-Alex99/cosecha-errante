import { Growth, lineThrough } from '../growth/brush.ts';
import { still } from '../growth/living.ts';
import { PINK, VINE, flowerOf } from '../growth/pieces.ts';
import style from './curtain.css?inline';

// Once for all the scenes.
const sheet = new CSSStyleSheet();
sheet.replaceSync(style);
document.adoptedStyleSheets.push(sheet);

/** Seconds without moving the mouse after which what can be pressed hides less of the picture. */
const CALMS = 3;

/** What can be pressed hangs from the bar, as in the menus: a stalk with its bud, and the flower once it is chosen. */
export function sprout(button: HTMLElement): void {
  const line = lineThrough([
    [3, 0],
    [3, 9],
    [6, 15],
    [13, 17],
  ]);
  const stalk = new Growth(18, 22).root({ line, wide: [2, 1.3], tones: VINE }).leaf(4, 10, 0.1, 7, VINE),
    flower = still(flowerOf(7, PINK, 7));
  stalk.flower(13, 17, 3, { petals: 4, tones: PINK, heart: PINK[1] });
  flower.classList.add('flower');
  button.append(still(stalk), flower);
}

/** What goes over the picture of a scene: the bars, the words, the dark and what skips it. */
export class Curtain {
  readonly el = document.createElement('div');
  private readonly words = document.createElement('p');
  protected readonly skip = document.createElement('button');
  /** Since the mouse moved. */
  private still = 0;
  /** How large a pixel of what grows is. */
  private px = 0;
  private readonly said: Record<string, number> = {};

  constructor(id: string, place: HTMLElement) {
    const { el, words, skip } = this;
    el.id = id;
    el.className = 'curtain';
    // So that whoever tells it can have the focus there, without any of its buttons being chosen.
    el.tabIndex = -1;
    words.role = 'status';
    skip.type = 'button';
    skip.textContent = 'Saltar';
    sprout(skip);
    el.append(words, skip);
    place.append(el);
    el.addEventListener('pointermove', () => {
      this.still = 0;
    });
  }

  step(dt: number): void {
    const px = Math.max(1, Math.round(Math.min(innerWidth / 640, innerHeight / 360) * 2) / 2);
    if (px !== this.px) this.el.style.setProperty('--px', `${(this.px = px)}px`);
    this.still += dt;
    const isCalm = this.still > CALMS;
    if (isCalm !== this.el.classList.contains('calm')) this.el.classList.toggle('calm', isCalm);
  }

  say(words: string): void {
    if (this.words.textContent !== words) this.words.textContent = words;
  }
  /** Each part of it, from 0 to 1. */
  cover(dark: number): void {
    this.set('--dark', dark);
  }
  frame(bars: number): void {
    this.set('--bars', bars);
  }
  protected set(name: string, much: number): void {
    if (this.said[name] === much) return;
    this.said[name] = much;
    this.el.style.setProperty(name, much.toFixed(3));
  }

  /** `leaves`: milliseconds in which what is behind it comes to be seen. */
  close(leaves: number): void {
    const { el } = this;
    this.say('');
    el.inert = true;
    el.animate({ opacity: [1, 0] }, { duration: leaves, fill: 'forwards' }).onfinish = () => el.remove();
  }
}
