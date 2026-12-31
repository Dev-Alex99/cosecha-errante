import type { ClipName } from '../art/atlas.ts';
import { aimOf } from './aim.ts';
import type { Act, Burning, Show } from './card.ts';

// Whoever burns with slow fire, in place of the fire of its own card: a low flame that does not go out, coals and some smoke.

/** A thread of it, small and thin: what is behind, above all the ring of a blow, has to be seen through it. */
const smoke: Show = (fx, x, y) => {
  if (Math.random() > 0.3) return;
  const aside = Math.random() * 10 - 5;
  fx.add(aside > 0 ? 'ember.puff' : 'ember.wisp', x + aside, y - 14, {
    vx: aside * 0.8,
    vy: -24,
    g: 8,
    alpha: 0.65,
    life: 0.8,
  });
};
/** From this radius on, a wider flame. */
const BIG = 11;

/** Lower than the usual fire, and seen from further: it has to be told at a glance who still burns. */
export const EMBERS: Burning = {
  show: smoke,
  light: { radius: 46, color: 0xffa040, night: 0.8, halo: 0.6, up: 3 },
  sound: 'burn',
};
export const embersOf = (radius: number, fades: boolean): ClipName =>
  radius < BIG ? (fades ? 'ember.smallFades' : 'ember.small') : fades ? 'ember.bigFades' : 'ember.big';
/** How big its light is: it beats, and shrinks at the end. `since`: seconds since it began to fade. */
export const glowOf = (time: number, since: number | null): number =>
  (1 + Math.sin(time * 6) * 0.07) * (since === null ? 1 : Math.max(0.35, 0.85 - since * 0.25));

/** How far it jumps, how long it takes and how far over their heads it goes. */
const LEAP = { far: 30, seconds: 0.36, high: 26, from: 10 } as const;
/** It goes from one to another: three tongues, one behind the other, over an arc, and sparks where it falls. */
export const LEAPS: Act = {
  show(fx, x, y, a) {
    const angle = aimOf(a),
      { far, seconds, high, from } = LEAP,
      g = (8 * high) / seconds ** 2;
    const [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
    for (const [clip, late] of [
      ['ember.lick', 0.6],
      ['ember.lick', 0.8],
      ['ember.tongue', 1],
    ] as const)
      fx.add(clip, x - dx / 2, y - dy / 2 - from, {
        vx: (dx * late) / seconds,
        vy: (dy * late) / seconds - (g * seconds) / 2,
        g,
        life: seconds,
        to: 0.8,
      });
    fx.puff(x + dx / 2, y + dy / 2 - from, 0xffe08a, 6, 46, 60);
    fx.sudden(x, y, { radius: 58, color: 0xffb050, night: 0.9, halo: 0.9, up: 12, seconds });
  },
  clip: null,
  sound: 'catch',
};
