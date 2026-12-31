import { PLOTS, TICK_RATE, WAY } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import { rnd } from '../render/fx.ts';
import type { Flash, Light } from '../render/lights.ts';
import type { Act, Show } from './card.ts';

// The beast watches over what is ripe while nobody is at home: how each plant falls asleep, and how it wakes up when
// somebody comes back. It arrives with its own part of the code, when the beast gets close to a village.

/** In seconds, and in pixels what its breath and its stretching make it taller. */
export const SLEEP = {
  nods: 0.7,
  stretches: 0.65,
  breath: { every: 3.6, taller: 1.6 },
  reach: 5,
  /** The warmth of the beast that lies there: it comes and goes with its breath. */
  light: { radius: 32, color: 0xffb468, night: 0.45, halo: 0.6, up: 7 },
  /** That same warmth, over the plant itself. */
  tint: (part: number): number =>
    (Math.round(255 - part * 10) << 16) | (Math.round(255 - part * 38) << 8) | Math.round(255 - part * 78),
} as const satisfies { light: Light; [part: string]: unknown };

/** How many units it goes in a second, from where everybody leaves and comes back: one after another. */
const SPREADS = 420;
/** Seconds until it gets to each plot. */
export const LAG = PLOTS.map(({ x, y }) => Math.hypot(x - WAY.from.x, y - WAY.from.y) / SPREADS);

const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const,
  LEAVES = [colour(RAMPS.leaf[2]), colour(RAMPS.leaf[3])] as const;
const flash: Flash = { radius: 46, color: 0xffd9a0, night: 0.6, halo: 0.3, up: 0, seconds: 1.2 };

/**
 * A ripe plant sheds gold, and a thread of it flies to where everyone leaves for the village: from there the plant is
 * often off the screen, and the thread says where it is.
 */
const call: Show = (fx, x, y) => {
  const top = y - 10,
    [dx, dy] = [WAY.from.x - x, WAY.from.y - top];
  for (const tint of GOLD) fx.puff(x, top, tint, 4, 30, -60);
  fx.flash(x, top, flash);
  const grains = Math.ceil(Math.hypot(dx, dy) / 42);
  for (let i = 0; i < grains; i++) {
    const along = i / grains;
    fx.add('px', x + dx * along + rnd(-4, 4), top + dy * along + Math.sin(along * 14 + x) * 7 + rnd(-3, 3), {
      vx: dx * 0.13,
      vy: dy * 0.13 - 9,
      g: 9,
      tint: GOLD[i % GOLD.length],
      life: 1.3 + along * 0.9,
      from: rnd(1.1, 1.6),
      to: 0.5,
    });
  }
};
const shakes: Show = (fx, x, y) => {
  for (const tint of LEAVES) fx.puff(x, y - 14, tint, 3, 60, 90);
  fx.puff(x, y - 16, GOLD[1], 3, 40, -30);
};

export const vigil = {
  /** Only words. */
  said: { show: null, clip: null, sound: 'silent' },
  /** A ripe plant that stays alone at home, and those that are with it: one is enough to be heard. */
  calls: { show: call, clip: null, sound: 'ripe' },
  callsToo: { show: call, clip: null, sound: 'silent' },
  /** Somebody is back. */
  stretches: { show: shakes, clip: null, sound: 'ripe' },
  stretchesToo: { show: shakes, clip: null, sound: 'silent' },
} as const satisfies Record<string, Act>;

export const lagTicks = (plot: number): number => Math.round(LAG[plot] * TICK_RATE);
