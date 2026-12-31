import { BOMB } from '@ce/shared';
import { play, seen } from '../../render/clips.ts';
import type { Flash } from '../../render/lights.ts';
import type { Act, CropCard, ShotCard } from '../card.ts';
import { PLANT_SOUNDS, given, plantClips } from './common.ts';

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
  use: { gesture: seen('player.pumpkin'), show: null, sound: 'throwBomb' },
};

export const bomb: ShotCard = {
  clip: play('bomb.fly'),
  arc: { ticks: BOMB.flight, height: 26 },
  light: null,
  // Throwing it is what should sound, and it lands with an event.
  sound: 'silent',
  // It lands, and that is another event.
  spent: { show: null, clip: null, sound: 'silent' },
  through: null,
  tail: null,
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
