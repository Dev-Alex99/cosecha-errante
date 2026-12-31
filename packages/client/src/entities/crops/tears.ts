import { TEARS, TICK_RATE } from '@ce/shared';
import { play, toBlow } from '../../render/clips.ts';
import type { Act, ShotCard } from '../card.ts';

// What an onion leaves where it breaks, and what the awakened one cries. They come with the part of the code of the onion.

const QUIET: Act = { show: null, clip: null, sound: 'silent' };
export const tears: ShotCard = {
  clip: play('tears.rain'),
  ends: { clip: toBlow('tears.lifts'), ticks: TICK_RATE * 0.8 },
  flat: true,
  sheer: 0.62,
  front: { clip: play('tears.veil'), ends: toBlow('tears.parts') },
  yields: { rx: TEARS.rx, ry: TEARS.ry, body: 0.35, front: 0.1 },
  light: { radius: 64, color: 0xcfeaf2, night: 0.5, halo: 0.05, up: 0 },
  sound: 'onionCry',
  spent: QUIET,
  through: null,
  tail: null,
};
/** What the awakened one cries. Its own blow already sounds. */
export const sob: ShotCard = {
  clip: play('tears.threat'),
  flat: true,
  light: null,
  sound: 'silent',
  spent: QUIET,
  through: null,
  tail: null,
};
