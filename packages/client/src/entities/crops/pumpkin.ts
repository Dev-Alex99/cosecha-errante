import { BOMB } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { QUIET_SHOT, PLANT_SOUNDS, given, plantClips, refused } from './common.ts';

export const pumpkin: CropCard = {
  ...plantClips('pumpkin', 0xffa63c),
  asleep: 'asleep.pumpkin',
  bead: `
    ...g..
    .oOgo.
    oOoooa
    oooooa
    ooaoaa
    .aaaa.`,

  sounds: { ...PLANT_SOUNDS, restless: 'restlessPumpkin', awaken: 'awakenPumpkin' },
  given: given('pumpkin', 'eatPumpkin', 'feedPumpkin'),
  refused: refused('pumpkin'),
  eaten: { says: 'Comer calabaza: te libra de un golpe', crumbs: 0xf08a3a },
  use: { gesture: seen('player.pumpkin'), show: null, sound: 'throwBomb' },
};

/** Throwing it is what sounds, and it lands with an event. */
export const bomb: ShotCard = {
  ...QUIET_SHOT,
  clip: play('bomb.fly'),
  arc: { ticks: BOMB.flight, height: 26 },
};

const BOOM_FLASH: Flash = { radius: 100, color: 0xffdc96, night: 1, halo: 0, up: 0, seconds: 0.35 };

export const boom: Act = {
  show(fx, x, y) {
    fx.jolt(6);
    fx.flash(x, y, BOOM_FLASH);
  },
  // With `heavyPulp`, `a` is how many more pixels it reaches.
  clip: (a) => (a > 0 ? 'blast.wide' : 'bomb.boom'),
  sound: 'boom',
};
