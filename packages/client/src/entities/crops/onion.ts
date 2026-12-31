import { TEARS, type EnemyDef } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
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

/** The rain of the beast on a dry plot. */
export const weep: Act = { show: null, clip: 'event.water', sound: 'silent' };
/** On whoever is in the tears, over whatever they do, and on a boss that still has many. */
export const WEEPING = 'tears.eyes';
export const FLOODED = 'tears.flood';
/** A boss throws off the last ones. Its body also shakes: see render/enemies.ts. */
export const shrugs: Act = {
  show: (fx) => fx.jolt(1),
  clip: 'tears.shaken',
  sound: 'onionShake',
};
/** From the centre of a boss to its eyes. */
export const eyesOf = (def: EnemyDef): number => (def.tall ?? 0) * 0.6;
