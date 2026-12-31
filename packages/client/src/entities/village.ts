import { RAMPS, colour } from '../art/palette.ts';
import type { Act } from './card.ts';

// What is seen and heard at the village of what players do there. What stands in it is in entities/buildings.ts.
// The sounds are borrowed: those of its own are still to be made (issue #164).

const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;
const DUST = colour(RAMPS.soil[4]);

/** What a boss left, on its way in. */
export const relicGiven: Act = {
  show(fx, x, y) {
    for (const tint of GOLD) fx.puff(x, y - 14, tint, 6, 46, -60);
    fx.flash(x, y, { radius: 70, color: 0xffe2a6, night: 0.8, halo: 0.4, up: 8, seconds: 0.6 });
  },
  clip: null,
  sound: 'upgrade',
};

/** One more level is finished. */
export const BUILT: Act = {
  show(fx, x, y) {
    fx.jolt(2.5);
    for (const dx of [-32, -12, 12, 32]) fx.puff(x + dx, y - 10, DUST, 9, 46, -26);
    for (const tint of GOLD) fx.puff(x, y - 40, tint, 10, 90, 40);
    fx.flash(x, y, { radius: 130, color: 0xffe2a6, night: 1, halo: 0.6, up: 20, seconds: 0.8 });
  },
  clip: null,
  sound: 'boonBuild',
};
