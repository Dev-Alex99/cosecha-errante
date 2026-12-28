import type { SpriteName } from '../../art/atlas.ts';
import { blink, bounce, play, sway, type Clip } from '../../render/clips.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { CropCard, Growth, Loot } from '../card.ts';

// What every crop shares for now.

export const SPROUTS = {
  dry: { sprite: 'sprout0', motion: sway },
  sprout: { sprite: 'sprout0', motion: sway },
  tall: { sprite: 'sprout1', motion: sway },
} as const satisfies Partial<Record<Growth, Clip>>;

/** From the ground to what a player holds. */
export const CHEST = 5;

type Fruit = 'corn' | 'chili';
/** The clips that every crop has with the same names. */
export const plantClips = (fruit: Fruit): Pick<CropCard, 'clips' | 'endings' | 'pickup'> => ({
  clips: {
    dry: play(`${fruit}.dry`),
    sprout: play(`${fruit}.sprout`),
    tall: play(`${fruit}.tall`),
    ripe: play(`${fruit}.ripe`),
    restless: play(`${fruit}.restless`),
  },
  endings: {
    harvested: `${fruit}.harvested`,
    eaten: `${fruit}.eaten`,
    awaken: 'crop.awaken',
  },
  pickup: {
    lie: play(`${fruit}.lie`),
    last: play(`${fruit}.last`),
    drop: { show: null, clip: 'crop.drop', sound: 'missing' },
    // From then on it is drawn as `last`.
    expiring: { show: null, clip: null, sound: 'missing' },
    lost: { show: null, clip: `${fruit}.lost`, sound: 'missing' },
  },
});

export const lootOf = (sprite: SpriteName): Loot => ({
  lie: { sprite, motion: bounce },
  last: { sprite, motion: blink },
  drop: { show: null, sound: 'missing' },
  expiring: { show: null, clip: null, sound: 'missing' },
  lost: { show: null, sound: 'missing' },
});

export const PLANT_LIGHTS: Readonly<Record<Growth, Light | null>> = {
  dry: null,
  sprout: null,
  tall: null,
  ripe: { radius: 24, color: 0xffe28a, night: 0.35, halo: 0.22, up: 4 },
  restless: { radius: 34, color: 0xff4030, night: 0.6, halo: 0.5, up: 4 },
};

export const PLANT_SOUNDS: Readonly<Record<Growth, Cue>> = {
  // Planting and watering it already sound.
  dry: 'silent',
  sprout: 'silent',
  tall: 'silent',
  ripe: 'missing',
  restless: 'missing',
};
