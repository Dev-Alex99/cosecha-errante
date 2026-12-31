import { RAMPS, colour } from '../art/palette.ts';
import type { Act } from './card.ts';

// What is seen and heard at the village of what players do there. What stands in it is in entities/buildings.ts.

const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;

/** What a boss left, on its way in. */
export const relicGiven: Act = {
  show(fx, x, y) {
    for (const tint of GOLD) fx.puff(x, y - 14, tint, 6, 46, -60);
    fx.flash(x, y, { radius: 70, color: 0xffe2a6, night: 0.8, halo: 0.4, up: 8, seconds: 0.6 });
  },
  clip: null,
  sound: 'relic',
};

/** One more level is finished. What is missing of it starts to fall into its place: see `FALLS.finale`. */
export const BUILT: Act = {
  show: null,
  clip: null,
  sound: 'built',
  beast: 'pleased',
};
