import { INK, RAMPS } from '../art/palette.ts';
import type { BaneCard } from '../entities/banes.ts';
import { Growth, lineThrough, type Point, type Tones } from './brush.ts';
import { Living, isCalm, still } from './living.ts';
import { CREAM, DRY, GOLD, flowerOf, lightOf } from './pieces.ts';

// The life of a boss: a root with thorns that hangs from the top of the screen.

/** At each side of what tells, where it comes from over the edge, and how high it is. In its pixels. */
export const ENDS = 11;
const HIGH = 28;
/** The row in which it stays. */
const ROW = 12;
/** From one thorn to the next. */
const THORNS = 9;
/** A snapshot rounds the life of everybody. */
const ROUNDS = 0.004;
/** Seconds that it takes to come out, and to go back. */
const GROWS = 1;
export const GOES = 0.5;

/** From one end to the other. What tells is as level as a root can be. */
function lineOf(long: number): Point[] {
  const wide = long + 2 * ENDS;
  const line = lineThrough([
    [3, 0],
    [4, 7],
    [ENDS + 3, ROW],
    [wide * 0.3, ROW + 1],
    [wide * 0.5, ROW],
    [wide * 0.7, ROW + 1],
    [wide - ENDS - 3, ROW],
    [wide - 4, 7],
    [wide - 3, 0],
  ]);
  return line.map(([x, y]): Point => [x, y + (x > ENDS && x < wide - ENDS ? Math.sin(x * 0.13) * 0.9 : 0)]);
}

/** All of it, with that bark. `thin`: where there is no life left. */
function rootOf(line: readonly Point[], wide: number, tones: Tones, thorns: Tones, thin = false): Growth {
  const picture = new Growth(wide, HIGH);
  for (let i = 15, up = -1; i < line.length - 12; i += THORNS, up = -up) {
    const [x, y] = line[i],
      lean = x < wide / 2 ? -1 : 1,
      size = (thin ? 4 : 6) + ((i * 7) % 3);
    const thorn = lineThrough([
      [x, y + up],
      [x - lean * 1.5, y + up * size * 0.7],
      [x - lean * 4, y + up * (size + 2)],
    ]);
    picture.root({ line: thorn, wide: [thin ? 1 : 1.9, 0.4], tones: thorns });
  }
  picture.root({ line, wide: thin ? [1.7, 1.7] : [3.6, 3.6], tones });
  // It comes from both ends at once, and shuts in the middle.
  const { births, width } = picture;
  for (let i = 0; i < births.length; i++) {
    const x = i % width;
    if (births[i]) births[i] = 1 + Math.round((Math.min(x, width - x) / width) * 2 * 254);
  }
  return picture;
}

/** What marks a change: a knot that holds it. Once it is over, it is open and dry. */
function knot(tones: Tones, open: boolean): Growth {
  const picture = new Growth(13, 17);
  picture.disc(6, 8, 5.6, INK);
  picture.disc(6, 8, 4.6, tones[open ? 0 : 1]);
  if (open) return picture.leaf(6, 8, -1.2, 6, DRY).leaf(6, 8, 1.9, 6, DRY);
  picture.disc(5.5, 7.4, 3.2, tones[2]);
  picture.disc(5, 6.8, 1.6, CREAM);
  return picture;
}

/** In its pixels: what a blow has to take at once to be worth showing, and when that is over. */
const WORTH = 4,
  OVER = 1;
/** Seconds that it waits, for the blow to be seen, and how much faster than that many seconds it goes to the life. */
const RESTS = 0.12,
  PACE = 7;

/**
 * What the latest blow has taken: it is seen for a moment and goes back towards what is left. Small blows that do not stop
 * never add up to one, so neither does it stay lit nor does it blink.
 */
export class Loss {
  /** Up to where it still reaches, in the pixels of the root, and whether it is seen. */
  upTo = 0;
  seen = false;
  private rests = 0;

  strike(before: number, after: number): void {
    if (this.seen || before - after < WORTH) return;
    this.upTo = before;
    this.rests = RESTS;
    this.seen = true;
  }
  step(dt: number, left: number): void {
    if (!this.seen) return;
    if (this.rests > 0) this.rests -= dt;
    else this.upTo = left + Math.max(0, this.upTo - left) * Math.exp(-dt * PACE);
    this.seen = this.upTo - left >= OVER;
  }
}

/** What it is about to get back. */
const GAINS = lightOf(RAMPS.tick[4]);
/** Where the flowers come out, and how large. */
const FLOWERS = [
  [0.1, 5],
  [0.28, 5],
  [0.5, 8],
  [0.71, 5],
  [0.9, 5],
] as const;

/** A part of it, and from where to where it is seen. */
interface Cut {
  readonly el: HTMLElement;
  from: number;
  to: number;
}
const cutOf = (tag: string): Cut => ({ el: document.createElement(tag), from: NaN, to: NaN });
/** Where that pixel of what tells is in the picture, which has its two ends besides. */
const edgeOf = (x: number, long: number): number => (x <= 0 ? 0 : x >= long ? long + 2 * ENDS : ENDS + x);

export class Bane {
  readonly el = document.createElement('div');
  private readonly grown: readonly Living[];
  /** What is left of it, what it has just lost and what it is about to get back. */
  private readonly full = cutOf('i');
  private readonly lost = cutOf('u');
  private readonly coming = cutOf('q');
  private readonly marks: { at: number; el: HTMLElement }[];
  private readonly loss = new Loss();
  private readonly long: number;
  /** In its pixels. */
  private left: number;

  /**
   * `long`: what tells, in its pixels. `life`: how much it has. `least`: see `set`. `anew`: it comes out now, and was not
   * there before.
   */
  constructor({ tones, light, thorns, marks }: BaneCard, long: number, life: number, least: number, anew: boolean) {
    const { el, full, lost, coming } = this;
    this.long = long;
    this.left = Math.ceil(life * long);
    const wide = long + 2 * ENDS,
      line = lineOf(long);
    const alive = new Living(rootOf(line, wide, tones, thorns)),
      dry = new Living(rootOf(line, wide, DRY, DRY, true));
    this.grown = [alive, dry];
    const sap = new Growth(wide, HIGH);
    for (const [x, y] of line) if (y > 7) sap.disc(x, y - 1, 0.8, light);
    const shines = document.createElement('s');
    shines.append(still(sap));
    full.el.append(alive.el, shines);
    lost.el.append(still(rootOf(line, wide, lightOf(CREAM), lightOf(CREAM))));
    el.append(dry.el, coming.el, lost.el, full.el);
    this.marks = marks.map((at) => {
      const one = document.createElement('b');
      one.style.left = `calc(${ENDS + at * long - 6} * var(--px))`;
      one.append(still(knot(thorns, false)), still(knot(tones, true)));
      one.classList.toggle('open', least <= at + ROUNDS);
      el.append(one);
      return { at, el: one };
    });
    this.draw();
    for (const one of this.grown) one.turn(true, anew ? GROWS : 0.01);
  }

  /**
   * From 0 to 1, and the least that it has had since it last got a part of it back: what is past stays open, though it eats.
   * Returns the knot that has just opened, if any.
   */
  set(life: number, least: number): HTMLElement | null {
    // Only what is empty says so.
    const left = Math.ceil(life * this.long - 1e-6);
    if (left < this.left && !isCalm()) this.loss.strike(this.left, left);
    this.left = left;
    let opened: HTMLElement | null = null;
    for (const { at, el } of this.marks) {
      const open = least <= at + ROUNDS;
      if (open && !el.classList.contains('open')) opened = el;
      el.classList.toggle('open', open);
    }
    return opened;
  }

  /** What it is about to get back, as a part of all its life. Nothing: 0. */
  regain(part: number): void {
    const { coming, long, left } = this;
    if (part > 0 && !coming.el.firstChild) coming.el.append(still(rootOf(lineOf(long), long + 2 * ENDS, GAINS, GAINS)));
    this.cut(coming, left, part > 0 ? Math.min(long, left + Math.ceil(part * long)) : left);
  }

  step(dt: number): void {
    this.loss.step(dt, this.left);
    this.draw();
  }

  /** It is over: what is dry flowers. */
  falls(): void {
    this.set(0, 0);
    this.regain(0);
    for (const [part, radius] of FLOWERS) {
      const flower = new Living(flowerOf(radius, GOLD, radius + 1, CREAM)),
        one = document.createElement('em');
      one.style.left = `calc(${ENDS + part * this.long} * var(--px))`;
      one.append(flower.el);
      this.el.append(one);
      flower.turn(true, 0.5, Math.abs(part - 0.5) * 0.7);
    }
  }
  /** Back where it came from, over the edge. */
  leaves(): void {
    this.el.classList.add('gone');
    for (const one of this.grown) one.turn(false, GOES);
  }

  private draw(): void {
    const { loss, left } = this;
    this.cut(this.full, 0, left);
    this.cut(this.lost, left, loss.seen ? Math.round(loss.upTo) : left);
  }
  /**
   * Only what goes from there to there is seen of it, in the pixels of what tells. The ends go with the first and the last
   * one. Nothing is written while it is the same, which is almost always.
   */
  private cut(one: Cut, from: number, to: number): void {
    if (one.from === from && one.to === to) return;
    one.from = from;
    one.to = to;
    const { long } = this,
      wide = long + 2 * ENDS;
    one.el.style.clipPath =
      to <= from
        ? 'inset(0 100% 0 0)'
        : `inset(0 ${100 - (edgeOf(to, long) / wide) * 100}% 0 ${(edgeOf(from, long) / wide) * 100}%)`;
  }
}
