import { DECOY } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
import type { CropCard, ShotCard } from '../card.ts';
import { PLANT_SOUNDS, given, plantClips } from './common.ts';

export const turnip: CropCard = {
  ...plantClips('turnip', 0xffb89a),
  asleep: 'turnip.asleep',
  bead: `
    .lgl..
    ..gl..
    .ssss.
    sYYYYa
    .YYYa.
    ..Ya..`,
  sounds: { ...PLANT_SOUNDS, restless: 'restlessTurnip', awaken: 'awakenTurnip' },
  given: given('turnip', 'eatTurnip', 'feedTurnip'),
  use: { gesture: seen('player.pumpkin'), show: null, clip: null, sound: 'throwBomb' },
};

export const thrownTurnip: ShotCard = {
  clip: play('thrown-turnip.fly'),
  arc: { ticks: DECOY.flight, height: 26 },
  light: null,
  // Throwing it is what should sound.
  sound: 'silent',
  // It sticks in the ground, and there it is another shot.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  lands: null,
  tail: null,
};
