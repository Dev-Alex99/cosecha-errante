import { still } from '../render/clips.ts';
import type { ShotCard } from './card.ts';

export const pebble: ShotCard = {
  clip: { sprite: 'pebble', motion: still },
  light: null,
  // The act of firing it already sounds.
  sound: 'silent',
  spent: { show: null, sound: 'missing' },
};
