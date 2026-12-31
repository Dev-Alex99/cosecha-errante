import { TEARS, TICK_RATE } from '@ce/shared';
import { play, seen, toBlow } from '../../render/clips.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { PLANT_SOUNDS, given, plantClips } from './common.ts';

export const onion: CropCard = {
  ...plantClips('onion', 0xbfe6ee),
  bead: `
    ..gl..
    ..Ya..
    .YYYa.
    YYyYya
    YYyYya
    .Yyya.`,
  sounds: { ...PLANT_SOUNDS, restless: 'restlessOnion', awaken: 'awakenOnion' },
  given: { ...given('onion', 'eatOnion', 'feedOnion'), clip: 'sobs.fall' },
  use: { gesture: seen('player.pumpkin'), show: null, clip: null, sound: 'throwBomb' },
};

export const thrownOnion: ShotCard = {
  clip: play('thrown-onion.fly'),
  arc: { ticks: TEARS.flight, height: 26 },
  light: null,
  // Throwing it is what should sound.
  sound: 'silent',
  // It breaks, and what comes out of it is another shot.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  tail: null,
};

const QUIET: Act = { show: null, clip: null, sound: 'silent' };
export const tears: ShotCard = {
  clip: play('tears.rain'),
  ends: { clip: toBlow('tears.lifts'), ticks: TICK_RATE * 0.8 },
  flat: true,
  sheer: 0.62,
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

/** The rain of the beast on a dry plot. */
export const weep: Act = { show: null, clip: 'event.water', sound: 'silent' };
/** On whoever is in the tears, over whatever they do. */
export const WEEPING = 'tears.eyes';
