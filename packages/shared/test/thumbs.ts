import { Btn, CROPS, DT, ENEMIES, PEBBLE, canBeHit, hitReach, type Enemy, type PlayerInput } from '../src/index.ts';
import { distance, type Point } from './ground.ts';

/** What somebody aims with. `taps`: it only touches the button, and the game chooses. `thumb`: it drags it from there. */
export type Hands = 'mouse' | 'thumb' | 'taps';

/** How many times what a mouse misses by: a thumb drags over 70 px of glass, and does not see what is under it. */
const MISSES: Readonly<Record<Hands, number>> = { mouse: 1, thumb: 2, taps: 0 };
/** Ticks between two touches of who goes on for as long as a fight lasts: three in each second. */
const TAPS = 10;
const SLING = PEBBLE.speed * PEBBLE.life * DT;

/** The rule of the game for a touch (client, touch/nearest.ts). scripts/touch-help.test.ts proves that they are the same. */
export function nearestInReach(enemies: Iterable<Enemy>, range: number, me: Point): Enemy | null {
  let found: Enemy | null = null,
    least = Infinity;
  for (const e of enemies) {
    const away = distance(e, me) - hitReach(e.kind);
    if (away > range || !canBeHit(e)) continue;
    const far = ENEMIES[e.kind].family === 'nest' ? away + range * 2 : away;
    if (far >= least) continue;
    least = far;
    found = e;
  }
  return found;
}

/** The two thumbs of whoever plays on a phone, with what somebody with a mouse would do, which they leave as it is. */
export class Thumbs {
  readonly misses: number;
  private readonly hands: Hands;
  /** Where the last touch went, as somewhere that goes along with them. It does not follow anybody. */
  private towards: Point = { x: 100, y: 0 };
  /** Until then it is where they walk. */
  private hasAimed = false;
  private next = 0;

  constructor(hands: Hands) {
    this.hands = hands;
    this.misses = MISSES[hands];
  }

  /** The same thumb shoots, throws and works, one thing at a time. */
  put(tick: number, me: Point, enemies: Iterable<Enemy>, input: PlayerInput): void {
    if (this.hands === 'mouse') return;
    if (input.buttons & Btn.Interact) input.buttons &= ~(Btn.Fire | Btn.Use);
    if (input.buttons & Btn.Use) input.buttons &= ~Btn.Fire;
    if (this.hands !== 'taps' || !(input.buttons & (Btn.Fire | Btn.Use))) return;
    const throws = (input.buttons & Btn.Use) !== 0;
    // Each crop that is thrown is a touch of its own. The sling goes on for as long as the finger stays.
    if (throws || tick >= this.next) {
      this.next = tick + TAPS;
      const to = nearestInReach(enemies, throws ? CROPS[input.crop].reach.range : SLING, me);
      if (to) {
        this.hasAimed = true;
        // On top of somebody there is no direction.
        if (distance(to, me) > 0) this.towards = { x: to.x - me.x, y: to.y - me.y };
      } else if (throws) input.buttons &= ~Btn.Use;
      else if (!this.hasAimed && (input.mx !== 0 || input.my !== 0)) this.towards = { x: input.mx, y: input.my };
    }
    input.ax = Math.round(me.x + this.towards.x);
    input.ay = Math.round(me.y + this.towards.y);
  }
}
