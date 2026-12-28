import type { ClipName, SpriteName } from '../../art/atlas.ts';
import { brace, hop, type Overlay, type Still } from '../../render/clips.ts';
import type { Light } from '../../render/lights.ts';
import type { Cue } from '../../sound/audio.ts';
import type { Act, Burning, EnemyCard } from '../card.ts';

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
  // What it hits, or the shot that leaves, is what sounds.
  strike: 'silent',
} as const satisfies Record<string, Cue>;

/** Of the awakened plants that nobody attends. */
export const looseClips = (sprite: SpriteName) => ({ loose: walking(sprite), gnaw: warning(sprite) });
export const LOOSE_ALARMS = { loose: true, gnaw: true } as const;
export const LOOSE_SOUNDS = { loose: 'missing', gnaw: 'missing' } as const satisfies Record<string, Cue>;

export const HURT: Overlay = { tint: 0xff8a80 };

/** The same for whoever burns. */
export const BURNING: Burning = {
  show: (fx, x, y) => fx.puff(x, y - 6, 0xffa030, 1, 16),
  light: { radius: 40, color: 0xff8030, night: 0.8, halo: 0.5, up: 5 },
  sound: 'burn',
};

const blow = (sound: Cue, clip: ClipName): Act => ({
  show: (fx, x, y, damage) => fx.number(x, y, damage),
  clip,
  sound,
});
/** What every parasite and every awakened plant has for now. */
export const PARASITE: Pick<EnemyCard, 'birth' | 'struck' | 'burning'> = {
  birth: { sound: 'missing' },
  struck: blow('hit', 'blow.parasite'),
  burning: BURNING,
};
export const AWAKENED: Pick<EnemyCard, 'birth' | 'struck' | 'burning'> = {
  // The event of waking up already sounds.
  birth: { sound: 'silent' },
  struck: blow('hitPlant', 'blow.plant'),
  burning: BURNING,
};

export const burst = (tint: number): Act => ({
  show(fx, x, y) {
    fx.puff(x, y - 5, tint, 12, 85);
    fx.add('ring', x, y - 4, { from: 0.05, to: 0.4, life: 0.22 });
  },
  sound: 'kill',
});
export const PARASITE_DEATH = burst(0x8a559f);
export const AWAKENED_DEATH = burst(0xf0a040);

export const AWAKENED_LIGHT: Light = { radius: 46, color: 0xffbe5a, night: 0.6, halo: 0, up: 6 };
