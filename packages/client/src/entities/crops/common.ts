import type { SpriteName } from '../../art/atlas.ts';
import { blink, bounce, sway, type Clip } from '../../render/clips.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { Growth, Loot } from '../card.ts';

// What every crop shares for now.

export const SPROUTS = {
  dry: { sprite: 'sprout0', motion: sway },
  sprout: { sprite: 'sprout0', motion: sway },
  tall: { sprite: 'sprout1', motion: sway },
} as const satisfies Partial<Record<Growth, Clip>>;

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
