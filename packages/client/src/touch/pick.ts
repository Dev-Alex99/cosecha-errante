import type { Snapshot } from '@ce/shared';
import { sapLeft } from '../alerts.ts';
import { secondsLeft } from '../council.ts';
import { still } from '../growth/living.ts';
import { PINK, flowerOf } from '../growth/pieces.ts';
import type { Hud } from '../hud.ts';
import { write } from '../page.ts';

/**
 * The box beside those of the crops that opens the cards. With the keys a whole sentence says it, which here would be over
 * whoever plays. The banner says it the first time, and at each dawn. It is always there, also with nothing left to open:
 * what is beside it is pressed without looking.
 */
export class PickBox {
  readonly el = document.createElement('div');
  private readonly says = document.createElement('b');
  private seen: Snapshot | null = null;

  constructor() {
    this.el.className = 'pick';
    this.el.dataset.key = 'KeyQ';
    this.el.append(still(flowerOf(7, PINK, 7)), this.says);
  }

  /** Once for each piece of news from the game. */
  show({ standing, said, about }: Choices, latest: Snapshot): void {
    if (latest === this.seen) return;
    this.seen = latest;
    const own = standing?.waiting ?? 0,
      // What they have said can be changed until it is decided.
      opens = own > 0 || said !== null,
      left = opens ? '' : sapLeft(standing?.sap ?? 0);
    this.el.classList.toggle('waits', own > 0 || said?.mine === null);
    this.el.classList.toggle('off', !opens);
    write(this.says, about === 'shell' ? `${secondsLeft(latest)} s` : own > 1 ? `x${own}` : left);
  }
}
type Choices = { readonly [Key in 'standing' | 'said' | 'about']: Hud[Key] };
