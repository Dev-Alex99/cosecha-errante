import { INK, RAMPS } from '../art/palette.ts';
import { Growth, lineThrough, type Tones } from './brush.ts';
import { Living } from './living.ts';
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

/** A pixel of whoever is in the flower, from their feet. */
export type Face = readonly { x: number; y: number; color: string }[];
export interface Seat {
  /** The middle of the flower. */
  at: Spot;
  /** Null if nobody is there. */
  who: { id: number; face: Face } | null;
}

export function flowerOf(who: Seat['who']): Growth {
  const growth = new Growth(SIDE, SIDE);
  growth.root({
    line: lineThrough([
      [MIDDLE - 9, MIDDLE + 20],
      [MIDDLE - 6, MIDDLE + 14],
      [MIDDLE - 1, MIDDLE + 5],
    ]),
    wide: [2, 1.4],
    tones: VINE,
    span: [0, 0.4],
  });
  if (!who) return growth.flower(MIDDLE, MIDDLE, BUD, { petals: 5, tones: NOBODY, heart: CREAM, span: [0.4, 1] });
  growth.flower(MIDDLE, MIDDLE, RADIUS, { petals: 8, tones: PETALS[who.id], heart: CREAM, span: [0.3, 0.8] });
  growth.disc(MIDDLE, MIDDLE, EYE, INK, 0.6, 0.2);
  growth.disc(MIDDLE, MIDDLE, EYE - 1, GOLD[3], 0.6, 0.2);
  growth.disc(MIDDLE + 1, MIDDLE + 2, EYE - 4, GOLD[2], 0.6, 0.2);
  for (const { x, y, color } of who.face) growth.dot(MIDDLE + x, MIDDLE + FEET + y, color, 0.85 - y * 0.004);
  return growth;
}

/** The four of a room, over the root. Each one opens when somebody comes in. */
export class Seats {
  private readonly box: HTMLElement;
  private shown: { who: number | null; at: Spot; living: Living }[] = [];

  constructor(box: HTMLElement) {
    this.box = box;
  }

  clear(): void {
    this.box.replaceChildren();
    this.shown = [];
  }

  /** `wait`: what the root takes to get there. */
  show(seats: readonly Seat[], wait: number): void {
    seats.forEach(({ at, who }, i) => {
      const id = who?.id ?? null,
        before = this.shown.at(i);
      const isSame = before?.who === id;
      if (before && isSame && before.at.x === at.x && before.at.y === at.y) return;
      // Whoever leaves takes some time to be missed: their flower closes, and then there is a bud.
      const closes = before && !isSame ? CLOSES : 0;
      if (before && closes) {
        before.living.turn(false, closes);
        setTimeout(() => before.living.el.remove(), closes * 1000);
      } else before?.living.el.remove();
      const living = new Living(flowerOf(who));
      const [x, y] = [at.x - MIDDLE, at.y - MIDDLE];
      living.el.style.translate = `calc(${Math.round(x)} * var(--px)) calc(${Math.round(y)} * var(--px))`;
      this.box.append(living.el);
      // It opens for whoever comes in, and not because the window has changed.
      living.turn(true, isSame ? 0.01 : 0.7, before ? closes : wait + i * 0.12);
      this.shown[i] = { who: id, at, living };
    });
  }
}
