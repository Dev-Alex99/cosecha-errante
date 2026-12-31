import type { Assets } from '../src/art/atlas.ts';
import { Facing } from '../src/facing.ts';
import { FeedingNews } from '../src/feeding.ts';
import { iconOf } from '../src/hands.ts';
import { Hud, growLimbs } from '../src/hud.ts';
import { Veil } from '../src/veil.ts';

/** The real interface, all at once and with what arrives later, with whatever the test has put in the place of the page. */
export function hudOn(image: (clip: string) => unknown = () => ({ width: 8, height: 8 })): Hud {
  const steps = growLimbs();
  for (;;) {
    const { done, value } = steps.next();
    if (!done) continue;
    const later = { iconOf, facing: new Facing(), feeding: new FeedingNews() },
      hud = Object.assign(new Hud({ image } as unknown as Assets, value), later);
    hud.addVeil(Veil);
    return hud;
  }
}
