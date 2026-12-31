import { play } from '../render/clips.ts';
import type { ShotCard } from './card.ts';

export const pebble: ShotCard = {
  clip: play('pebble.fly'),
  light: null,
  // The act of firing it already sounds.
  sound: 'silent',
  spent: { show: null, clip: 'pebble.spent', sound: 'spent' },
  through: null,
  lands: null,
  tail: null,
};
