import { TEARS } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { QUIET_SHOT, PLANT_SOUNDS, given, plantClips, refused } from './common.ts';

export const onion: CropCard = {
  ...plantClips('onion', 0xbfe6ee),
  asleep: 'onion.asleep',
  bead: `
    ..gl..
    ..Ya..
    .YYYa.
    YYyYya
    YYyYya
    .Yyya.`,
  sounds: { ...PLANT_SOUNDS, restless: 'restlessOnion', awaken: 'awakenOnion' },
  given: { ...given('onion', 'eatOnion', 'feedOnion'), clip: 'sobs.fall' },
  refused: refused('onion'),
  eaten: { says: 'Comer cebolla: riegas', crumbs: 0x9fd6e6 },
  use: { gesture: seen('player.pumpkin'), show: null, clip: null, sound: 'throwBomb' },
};

/** Throwing it is what sounds. It breaks, and what comes out of it is another shot. */
export const thrownOnion: ShotCard = {
  ...QUIET_SHOT,
  clip: play('thrown-onion.fly'),
  arc: { ticks: TEARS.flight, height: 26 },
};

/** The rain of the beast on a dry plot. */
export const weep: Act = { show: null, clip: 'event.water', sound: 'silent' };
