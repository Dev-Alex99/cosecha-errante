import { RAMPS } from '../art/palette.ts';
import { Growth, lineThrough, type Tones } from './brush.ts';
import { Living } from './living.ts';
import { BARK, BLUE, PINK, VINE } from './pieces.ts';

/** From the edge of the screen to the middle of the flower, in its pixels. */
const STEM = 34;
const RADIUS = 19,
  EYE = 11;
const SIDE = 2 * RADIUS + 5,
  MIDDLE = (SIDE - 1) / 2;
/** One for each card. None is as those that warn over a plant: those are cream and gold, and have a face. */
const LILAC: Tones = RAMPS.tick.slice(1);
const DYES = [PINK, BLUE, LILAC];
const GROWS = 0.5,
  /** From one to the next. */
  LATER = 0.07;

/** The flower of a card, on a root that comes up from the edge of the screen. Its dark eye is the place of a picture. */
export class Bloom {
  readonly el = document.createElement('span');
  private readonly parts: readonly Living[];
  private readonly wait: number;

  constructor(i: number) {
    const stem = new Growth(SIDE, STEM),
      flower = new Growth(SIDE, SIDE);
    const line = lineThrough([
      [MIDDLE + (i - 1) * 5, STEM],
      [MIDDLE + 4 - i * 3, STEM * 0.6],
      [MIDDLE, 0],
    ]);
    stem
      .root({ line, wide: [2.8, 2], tones: BARK })
      .leaf(line[12][0], line[12][1], i % 2 ? -2.6 : -0.5, 9, VINE, [0.5, 1]);
    flower.flower(MIDDLE, MIDDLE, RADIUS, { petals: 9, tones: DYES[i % 3], heart: RAMPS.hide[0] });
    flower.disc(MIDDLE, MIDDLE, EYE, RAMPS.tick[0], 0, 0.5);
    this.wait = i * LATER;
    this.parts = [stem, flower].map((growth) => new Living(growth));
    this.el.className = 'bloom';
    this.el.append(...this.parts.map(({ el }) => el));
  }

  /** It comes out again from nothing. */
  grow(): void {
    this.parts.forEach((part, i) => part.sprout(GROWS, this.wait + i * 0.12));
  }
}
