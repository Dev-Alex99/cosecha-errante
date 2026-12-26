import type { SpriteName } from '../../art/atlas.ts';
import { brace, hop, type Overlay, type Still } from '../../render/clips.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { EventCard } from '../card.ts';

// What several enemies share. What only one has is in its own file.

export const walking = (sprite: SpriteName): Still => ({ sprite, motion: hop });
export const warning = (sprite: SpriteName): Still => ({ sprite, motion: brace, tint: 0xffd0a0 });

/** Of the states every enemy that bites or fires goes through. */
export const commonClips = (sprite: SpriteName) => ({
  walk: walking(sprite),
  warn: warning(sprite),
  strike: walking(sprite),
});
export const COMMON_SOUNDS = {
  walk: 'missing',
  warn: 'missing',
  // What it hits is what sounds.
  strike: 'silent',
} as const satisfies Record<string, Cue>;

export const HURT: Overlay = { tint: 0xff8a80 };

export const burst = (tint: number): EventCard => ({
  atOnce: false,
  show(fx, x, y) {
    fx.puff(x, y - 5, tint, 12, 85);
    fx.add('ring', x, y - 4, { from: 0.05, to: 0.4, life: 0.22 });
  },
  sound: 'kill',
});
export const PARASITE_DEATH = burst(0x8a559f);
export const AWAKENED_DEATH = burst(0xf0a040);

export const AWAKENED_LIGHT: Light = { radius: 28, color: 0xff5040, day: 0, night: 0.7, up: 6 };
/** Instead of its own, whoever it is. */
export const BURNING: Light = { radius: 30, color: 0xff8030, day: 0.5, night: 0, up: 5 };
