import { INK, RAMPS } from '../art/palette.ts';
import type { Face } from '../face.ts';
import { Growth, lineThrough, type Tones } from './brush.ts';
import { Living, isCalm, withdraw } from './living.ts';
import type { Spot } from './menu.ts';
import { CREAM, GOLD, VINE } from './pieces.ts';

/** The petals of each player, of the colour that they wear. */
const PETALS: readonly Tones[] = [RAMPS.ice.slice(1), GOLD, RAMPS.linen.slice(1), RAMPS.locust];
const NOBODY: Tones = RAMPS.hide;
/** Of a flower, of its eye, and of the bud of a free seat. */
const RADIUS = 23,
  EYE = 15,
  BUD = 6;
/** Of the picture of each one, and where the middle of the flower is. */
const SIDE = 2 * RADIUS + 7,
  MIDDLE = (SIDE - 1) / 2;
/** Seconds. */
const CLOSES = 0.35;
/** From there to the feet of whoever is in it. */
const FEET = 13;

export interface Seat {
  /** The middle of the flower. */
  at: Spot;
  /** Null if nobody is there. */
  who: { id: number; face: Face } | null;
  /** What says it under the flower. */
  name: HTMLElement;
}

/** `over`: how much more there is over it, for what is taller than the flower. */
export function flowerOf(who: Seat['who'], over = 0): Growth {
  const growth = new Growth(SIDE, SIDE + over),
    middle = MIDDLE + over;
  growth.root({
    line: lineThrough([
      [MIDDLE - 9, middle + 20],
      [MIDDLE - 6, middle + 14],
      [MIDDLE - 1, middle + 5],
    ]),
    wide: [2, 1.4],
    tones: VINE,
    span: [0, 0.4],
  });
  if (!who) return growth.flower(MIDDLE, middle, BUD, { petals: 5, tones: NOBODY, heart: CREAM, span: [0.4, 1] });
  growth.flower(MIDDLE, middle, RADIUS, { petals: 8, tones: PETALS[who.id], heart: CREAM, span: [0.3, 0.8] });
  growth.disc(MIDDLE, middle, EYE, INK, 0.6, 0.2);
  growth.disc(MIDDLE, middle, EYE - 1, GOLD[3], 0.6, 0.2);
  growth.disc(MIDDLE + 1, middle + 2, EYE - 4, GOLD[2], 0.6, 0.2);
  for (const { x, y, color } of who.face) growth.dot(MIDDLE + x, middle + FEET + y, color, 0.85 - y * 0.004);
  return growth;
}

interface Shown {
  living: Living;
  /** Of whoever is in it. */
  face: Face | undefined;
  at: Spot;
  place: number;
}
/** To where it already is, from that far to its right. */
function slide(el: HTMLElement, far: number): void {
  if (isCalm()) return;
  const from = `translateX(calc(${far} * var(--px)))`;
  el.animate([{ transform: from }, { transform: 'none' }], { duration: CLOSES * 1000, easing: 'ease-in-out' });
}

/** The four of a room, over the root. Each one opens when somebody comes in, and goes with them wherever they sit. */
export class Seats {
  private readonly box: HTMLElement;
  private readonly flowers = new Map<number, Shown>();
  /** By their place. */
  private readonly buds = new Map<number, Shown>();

  constructor(box: HTMLElement) {
    this.box = box;
  }

  leave(): void {
    withdraw(
      this.box,
      [...this.flowers.values(), ...this.buds.values()].map(({ living }) => living),
    );
    this.flowers.clear();
    this.buds.clear();
  }

  /** `wait`: what the root takes to get there. */
  show(seats: readonly Seat[], wait: number): void {
    const isNew = this.flowers.size + this.buds.size === 0;
    // Whoever leaves takes some time to be missed: their flower closes, and the others move up.
    for (const id of this.flowers.keys()) if (!seats.some(({ who }) => who?.id === id)) this.close(this.flowers, id);
    seats.forEach(({ at, who, name }, i) => {
      if (who) this.close(this.buds, i);
      const [all, key] = who ? [this.flowers, who.id] : [this.buds, i],
        before = all.get(key),
        face = who?.face;
      if (before) {
        // With their name, and at once if it is the window that has changed.
        if (before.place !== i) for (const el of [before.living.el, name]) slide(el, before.at.x - at.x);
        before.place = i;
        this.put(before, at);
        if (before.face === face) return;
        // They have something else on: it is seen at once.
        const { el } = before.living;
        before.face = face;
        before.living = new Living(flowerOf(who));
        before.living.turn(true, 0.01);
        el.replaceWith(before.living.el);
        this.put(before, at);
      } else {
        const shown = { living: new Living(flowerOf(who)), face, at, place: i };
        all.set(key, shown);
        this.put(shown, at);
        this.box.append(shown.living.el);
        shown.living.turn(true, 0.7, isNew ? wait + i * 0.12 : CLOSES);
      }
    });
  }

  private put(shown: Shown, at: Spot): void {
    shown.at = at;
    const [x, y] = [at.x - MIDDLE, at.y - MIDDLE];
    shown.living.el.style.translate = `calc(${Math.round(x)} * var(--px)) calc(${Math.round(y)} * var(--px))`;
  }

  private close(all: Map<number, Shown>, key: number): void {
    const shown = all.get(key);
    if (!shown) return;
    all.delete(key);
    shown.living.turn(false, CLOSES);
    setTimeout(() => shown.living.el.remove(), CLOSES * 1000);
  }
}
