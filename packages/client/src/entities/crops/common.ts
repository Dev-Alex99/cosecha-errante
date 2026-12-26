import { sway, type Clip } from '../../render/clips.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { Growth } from '../card.ts';

// What every crop shares for now.

export const SPROUTS = {
  dry: { sprite: 'sprout0', motion: sway },
  sprout: { sprite: 'sprout0', motion: sway },
  tall: { sprite: 'sprout1', motion: sway },
} as const satisfies Partial<Record<Growth, Clip>>;

export const PLANT_LIGHTS: Readonly<Record<Growth, Light | null>> = {
  dry: null,
  sprout: null,
  tall: null,
  ripe: { radius: 18, color: 0xffe28a, day: 0.22, night: 0, up: 4 },
  restless: { radius: 26, color: 0xff4030, day: 0.5, night: 0, up: 4 },
};

export const PLANT_SOUNDS: Readonly<Record<Growth, Cue>> = {
  // Planting and watering it already sound.
  dry: 'silent',
  sprout: 'silent',
  tall: 'silent',
  ripe: 'missing',
  restless: 'missing',
};
