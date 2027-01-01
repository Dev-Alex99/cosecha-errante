import { DECOY, ENEMIES, EnemyKind } from '@ce/shared';
import { play, toBlow } from '../../render/clips.ts';
import type { ShotCard } from '../card.ts';

/** A turnip stuck in the ground. Every parasite that it has called is next to it, and what they bite off it is seen. */
export const decoy: ShotCard = {
  clip: play('decoy.whole'),
  ends: { clip: toBlow('decoy.swells'), ticks: DECOY.swells },
  stands: {
    worn: [play('decoy.whole'), play('decoy.bitten'), play('decoy.gnawed'), play('decoy.rind')],
    life: DECOY.lasts,
    // All those that bite it: its face and its leaves are what says how much is left.
    over: DECOY.radius + ENEMIES[EnemyKind.Tick].radius + 5,
    // Its own sound is that of sticking in the ground.
    sticks: { show: (fx) => fx.jolt(1), clip: 'decoy.lands', sound: 'silent' },
    bitten: { show: null, clip: 'decoy.bite', sound: 'decoyBitten' },
    swells: { show: null, clip: null, sound: 'decoySwells' },
    bursts: {
      show(fx, x, y) {
        fx.flash(x, y, { radius: 90, color: 0xffc46a, night: 0.8, halo: 0.4, up: 8, seconds: 0.2 });
        fx.jolt(2);
      },
      clip: 'decoy-thorns.fly',
      sound: 'decoyBursts',
    },
  },
  light: { radius: 52, color: 0xffc46a, night: 0.75, halo: 0.25, up: 12 },
  sound: 'decoyLands',
  spent: { show: (fx, x, y) => fx.puff(x, y - 10, 0xffe0b0, 8, 50, 80), clip: 'decoy.gone', sound: 'decoyGone' },
  through: null,
  lands: null,
  tail: null,
};
