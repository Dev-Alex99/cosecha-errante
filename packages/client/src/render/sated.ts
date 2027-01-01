import { BEAST } from '@ce/shared';

/** From here on it takes nothing more: see `choreAt`. It is always hungry, so it does not stay there for even half a second. */
const FULL = BEAST.foodMax - 1;
/** Food under which it no longer looks full. Without it, its face and what is said of it would blink. */
const ROOM = BEAST.foodMax - 5;

/** Whether the beast is full, for whoever looks at it. */
export class Sated {
  private full = false;

  see(food: number): boolean {
    this.full = food >= FULL || (this.full && food >= ROOM);
    return this.full;
  }
}
