import type { Phase } from '@ce/shared';
import { beat, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';

export const heart: { clip: Clip; light: Light } = {
  clip: { sprite: 'heart', motion: beat },
  light: { radius: 150, color: 0xffb090, night: 1, halo: 0, up: 8 },
};

/** What the beast does by itself: each step it takes, and when it stops because it has nothing to eat. */
export const BEAST_SOUNDS = { step: 'beastStep', hungry: 'beastHungry' } as const satisfies Record<string, Cue>;

/** How the journey ends. */
export const JOURNEY_SOUNDS: Readonly<Record<keyof typeof Phase, Cue>> = {
  Lobby: 'silent',
  Playing: 'silent',
  Won: 'victory',
  Lost: 'defeat',
};
