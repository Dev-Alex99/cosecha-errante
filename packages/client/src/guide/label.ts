import { MOUTH, PLOTS, isAtMouth } from '@ce/shared';
import { LESSON_CARDS } from '../entities/lesson.ts';
import { scatter } from '../growth/bits.ts';
import { Living, isCalm, still } from '../growth/living.ts';
import { cropName, keyName } from '../input.ts';
import { $, onSized, write } from '../page.ts';
import type { FrameData } from '../render/moment.ts';
import type { Sight } from '../sight.ts';
import { ENDS, EDGES, REACH, Stalk, budOf, leafAround } from './leaf.ts';
import type { Place, Press } from './lessons.ts';
import type { Asked } from './tutor.ts';

/** What is never covered while it says something: the alarm, what is said in the middle and the corners. */
const OTHERS =
  '#alarm:not(:empty), #notice:not(:empty), #banner.show, #title.show > canvas, #journey.show, #beast, #trip, #bane.on, .front, #mine, #slots, #hint:not(:empty), .round, .pick';
/** From the edge of the window, and from what must not be covered. In px. */
const MARGIN = 8;
/** Seconds between two looks at what there is around, and times a second that it goes to its place. */
const LOOKS = 0.2,
  FOLLOWS = 9;
/** Against the things of the world, what covering the interface is worth. The rest of it is read too, and does not move. */
const INTERFACE = 4;
/** Times a second that it goes to another place, for how many seconds. */
const SLIDES = 4,
  SLIDING = 1;
/** What it names is another thing if it goes this far at once, in units: for that one it looks for a place again. */
const ANOTHER = 30;
/** How long what has just been done goes on being seen, in ms. */
const GLAD = 900;
/** Seconds that its leaf and its stalk take to come out. */
const SPROUTS = 0.35;

/** Where it can go, from what it names: to which side, and over it or under it, or farther. The first ones are better. */
const PLACES = [
  [0, -1],
  [-1, -1],
  [1, -1],
  [0, 1],
  [0, -2],
  [0, 2],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [1, 1],
  [-1, -2],
  [1, -2],
  [0, -3],
] as const;

const WALK = ['up', 'left', 'down', 'right'] as const;
export function nameOfPress(press: Press): string {
  if (press === 'walk') return WALK.map(keyName).join('');
  return typeof press === 'number' ? cropName(press) : keyName(press);
}
/** As the rest of the interface says what a key does. */
export const phraseOf = ({ press, text }: Pick<Asked, 'press' | 'text'>): string =>
  press === null ? text : `${nameOfPress(press)} · ${text}`;

const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n));

/**
 * Whether what the interact key does where this player is, or the nest that they have beside them, is what is being asked
 * for: then the hint says the same. Over a ripe plant it says that it is harvested, whatever is asked for farther away.
 */
export function isHinted(
  { name, at, lesson, press }: Asked,
  { x, y, hintPlot }: Pick<FrameData, 'x' | 'y' | 'hintPlot'>,
): boolean {
  if (isAtMouth(x, y)) return at === MOUTH;
  if (hintPlot >= 0) return at === PLOTS[hintPlot];
  // Whoever throws it, from where they are.
  if (at === MOUTH) return press === 'interact';
  return name === 'nest' && Math.hypot(at.x - x, at.y - y) <= lesson.reach + 8;
}

/** Something that is never covered, in units of the world. */
export interface Spot extends Place {
  half: number;
  high: number;
  low: number;
  /** Against the rest, from 0 to 1: all of it, if it does not say. */
  matters?: number;
}

/** The words of the beast, on a leaf that points at what they name. */
export class Label {
  private readonly el = document.createElement('p');
  private readonly words = document.createElement('span');
  private readonly buds = document.createElement('span');
  private readonly stalk = new Stalk();
  private leaf: Living | null = null;
  private glad = 0;
  private said = '';
  private name: string | undefined;
  private opened = 0;
  private boxes: DOMRect[] = [];
  private weights: number[] = [];
  private wait = 0;
  /** Seconds that it still takes to go to another place. */
  private slides = 0;
  private width = 0;
  private height = 0;
  private place = -1;
  /** Of what it names, the last time. */
  private goalX = 0;
  private goalY = 0;
  /** Where it is, in px, how much of its stalk is out, and seconds that it has been there. */
  private x = 0;
  private y = 0;
  private out = 0;
  private time = 0;
  /** Pixels of the page in each of the picture. */
  private px = 2;

  constructor() {
    this.el.id = 'lesson';
    this.el.setAttribute('role', 'status');
    this.buds.className = 'buds';
    this.buds.setAttribute('aria-hidden', 'true');
    this.el.append(this.stalk.el, this.words, this.buds);
    $('#hud').append(this.el);
    onSized(() => this.fit());
  }

  /** The interface has another size, or the window has: so has its leaf, and it looks for a place again. */
  private fit(): void {
    if (!this.leaf || !this.el.matches('.on, .known')) return;
    this.grow(false);
    this.place = -1;
  }

  /** Null: nothing. `isHinted`: the hint says the same. */
  say(asked: Asked | null, isHinted: boolean): void {
    this.el.classList.toggle('same', isHinted);
    const text = asked ? phraseOf(asked) : '',
      now = `${asked?.name} ${text} ${asked?.done}`;
    if (now === this.said) return;
    // Another thing is said on another leaf, which comes out where that is.
    const isNew = !this.el.classList.contains('on') || asked?.name !== this.name;
    this.name = asked?.name;
    this.said = now;
    this.el.classList.toggle('on', asked !== null);
    if (!asked) return;
    this.el.classList.remove('known');
    if (isNew) this.opened = asked.done;
    this.count(asked);
    if (this.words.textContent !== text || isNew) {
      write(this.words, text);
      this.grow(isNew);
    }
    this.wait = 0;
    if (!isNew) return;
    this.place = -1;
    this.out = 0;
  }

  /** What was asked for is done, and it does not come back. */
  bloom({ lesson }: Asked): void {
    this.count({ lesson, done: lesson.times ?? 1 });
    this.el.classList.add('known');
    clearTimeout(this.glad);
    this.glad = window.setTimeout(() => this.el.classList.remove('known'), GLAD);
    scatter(this.el, LESSON_CARDS.thanks.bits);
  }

  /** Another leaf, as large as what it says now. */
  private grow(isNew: boolean): void {
    const { offsetWidth: width, offsetHeight: height } = this.el;
    this.px = parseFloat(getComputedStyle(this.el).getPropertyValue('--px')) || 2;
    const leaf = new Living(leafAround(width / this.px, height / this.px));
    leaf.el.classList.add('leaf');
    this.leaf?.el.remove();
    this.el.prepend(leaf.el);
    this.leaf = leaf;
    leaf.sprout(isNew ? SPROUTS : 0.01);
    this.width = width + 2 * ENDS * this.px;
    this.height = height + 2 * EDGES * this.px;
  }

  /**
   * `goal`: the place where it is done. `up`: how high over it, in units. `named`: what it points at, which can be out
   * of the screen. `spots`: what else must be seen.
   */
  follow(dt: number, goal: Place, up: number, named: Place, spots: readonly Spot[], sight: Sight): void {
    if (!this.el.classList.contains('on') && !this.el.classList.contains('known')) return;
    const { x: left, y: top, scale } = sight;
    this.time += dt;
    const goalX = (goal.x - left) * scale,
      goalY = (goal.y - top) * scale,
      toX = (named.x - left) * scale,
      toY = (named.y - top) * scale;
    const isNew = this.place < 0,
      isAnother = Math.hypot(goal.x - this.goalX, goal.y - this.goalY) > ANOTHER;
    this.goalX = goal.x;
    this.goalY = goal.y;
    // It stays in its place for as long as it says the same of the same thing: whoever reads it does not look for it.
    // What gets under it is seen through it, as through the rest of the interface. From the interface it slides away.
    if ((this.wait -= dt) <= 0 || isNew || isAnother) {
      this.wait = LOOKS;
      this.look(spots, sight);
      if (!isNew) this.put(PLACES[this.place], goalX, goalY, up * scale, toX, toY);
      if (isNew || isAnother || at.isOnInterface) {
        const { place } = this;
        this.choose(goalX, goalY, up * scale, toX, toY);
        if (!isNew && place !== this.place) this.slides = SLIDING;
      }
    }
    this.slides -= dt;
    this.put(PLACES[this.place], goalX, goalY, up * scale, toX, toY);
    if (this.wait === LOOKS) this.el.classList.toggle('veiled', at.isOver);
    const k = isNew || isCalm() ? 1 : 1 - Math.exp(-(this.slides > 0 ? SLIDES : FOLLOWS) * dt);
    this.x += (at.x - this.x) * k;
    this.y += (at.y - this.y) * k;
    const { px, width, height } = this;
    const x = Math.round(this.x),
      y = Math.round(this.y);
    this.el.style.translate = `${x + ENDS * px}px ${y + EDGES * px}px`;
    // From the side of the leaf that is closest to what it names.
    const inside = 9 * px;
    let fromX = clamp(toX, x + width * 0.25, x + width * 0.75),
      fromY = toY > y + height ? y + height - inside : y + inside;
    if (toY > y && toY < y + height)
      [fromX, fromY] = [toX < x + width / 2 ? x + inside : x + width - inside, y + height / 2];
    const { el } = this.stalk;
    el.style.translate = `${Math.round(fromX - x - ENDS * px)}px ${Math.round(fromY - y - EDGES * px)}px`;
    this.out = isCalm() ? 1 : Math.min(1, this.out + dt / SPROUTS);
    this.stalk.draw((toX - fromX) / px, (toY - fromY) / px, this.out, isCalm() ? 0 : this.time);
  }

  private look(spots: readonly Spot[], { x: left, y: top, scale }: Sight): void {
    this.boxes = Array.from(document.querySelectorAll(OTHERS))
      .filter((el) => el.checkVisibility({ visibilityProperty: true }))
      .map((el) => el.getBoundingClientRect());
    this.weights = this.boxes.map(() => INTERFACE);
    for (const { x, y, half, high, low, matters = 1 } of spots) {
      this.weights.push(matters);
      this.boxes.push(
        new DOMRect((x - half - left) * scale, (y - high - top) * scale, 2 * half * scale, (high + low) * scale),
      );
    }
  }

  /** The first place where it covers nothing, or the least. */
  private choose(x: number, y: number, up: number, toX: number, toY: number): void {
    let least = Infinity;
    PLACES.forEach((place, i) => {
      const area = this.put(place, x, y, up, toX, toY);
      if (area < least) [this.place, least] = [i, area];
    });
  }

  /** Leaves that place in `at`, and tells how much of the rest it would cover there. `isOver`: something that matters. */
  private put(
    [side, over]: (typeof PLACES)[number],
    x: number,
    y: number,
    up: number,
    toX: number,
    toY: number,
  ): number {
    const { width, height } = this;
    at.x = x - width / 2 + side * (width / 2 + up * 0.8);
    at.y =
      over === 0
        ? y - height / 2
        : over > 0
          ? y + 0.8 * up + height * (over - 1) * 1.15
          : y - up - height * (1 + (-over - 1) * 1.15);
    // What is out of the screen is pointed at from far enough of the edge for the stalk to be seen.
    const stalk = REACH * this.px * 0.8;
    at.x = clamp(at.x, MARGIN + (toX < 0 ? stalk : 0), innerWidth - width - MARGIN - (toX > innerWidth ? stalk : 0));
    at.y = clamp(at.y, MARGIN + (toY < 0 ? stalk : 0), innerHeight - height - MARGIN - (toY > innerHeight ? stalk : 0));
    let area = 0;
    at.isOver = at.isOnInterface = false;
    for (let i = 0; i < this.boxes.length; i++) {
      const { left, top, right, bottom } = this.boxes[i];
      const wide = Math.min(right, at.x + width) - Math.max(left, at.x) + MARGIN,
        tall = Math.min(bottom, at.y + height) - Math.max(top, at.y) + MARGIN;
      if (wide <= 0 || tall <= 0) continue;
      area += wide * tall * this.weights[i];
      // What is only close to it is seen well.
      if (this.weights[i] < 1 || wide <= MARGIN || tall <= MARGIN) continue;
      at.isOver = true;
      at.isOnInterface ||= this.weights[i] === INTERFACE;
    }
    return area;
  }

  /** One bud for each time that it takes, open if it has been done. */
  private count({ lesson: { times = 1 }, done }: Pick<Asked, 'lesson' | 'done'>): void {
    this.buds.hidden = times === 1;
    if (times === 1) return;
    open ??= still(budOf(true));
    shut ??= still(budOf(false));
    this.buds.replaceChildren(
      ...Array.from({ length: times }, (_, i) => {
        const from = (i < done ? open : shut)!,
          bud = from.cloneNode() as HTMLCanvasElement;
        bud.getContext('2d')!.drawImage(from, 0, 0);
        if (i === done - 1 && done > this.opened) bud.classList.add('opens');
        return bud;
      }),
    );
    this.opened = done;
  }
}
const at = { x: 0, y: 0, isOver: false, isOnInterface: false };
let open: HTMLCanvasElement | null = null,
  shut: HTMLCanvasElement | null = null;
