import type { Cue } from '../sound/audio.ts';

/** How something of the interface moves once. `css` is that style.css already does it. */
export type ScreenMotion = 'css' | { frames: Keyframe[]; ms: number };

export interface ScreenCard {
  sound: Cue;
  /** Null if there is nothing to move. Without it, it is still to be done: `pnpm arte faltan` lists it. */
  motion?: ScreenMotion | null;
}

/** All that happens in the interface, outside the world. `Hud.mark` shows each one on whatever it is about. */
export const SCREEN_CARDS = {
  accept: { sound: 'accept' },
  cancel: { sound: 'cancel' },
  /** A form that cannot be sent, a room that does not exist, no server. */
  fail: { sound: 'missing' },
  /** The window of the room, of the end or of the volume. */
  open: { sound: 'missing' },
  close: { sound: 'silent' },
  choose: { sound: 'choose' },
  /** The key does nothing now: nothing left of that crop, or nothing to do with it there. */
  denied: { sound: 'missing' },
  /** The number of a crop in the store goes up or down. What was done to get there already sounds. */
  gain: { sound: 'silent' },
  spend: { sound: 'silent' },
  /** It was the last one. */
  last: { sound: 'missing' },
  full: { sound: 'missing' },
  heartLow: { sound: 'missing', motion: 'css' },
  foodLow: { sound: 'missing', motion: 'css' },
  lifeLow: { sound: 'missing', motion: 'css' },
  /** A plant goes for the heart and nobody attends it. */
  alarm: { sound: 'missing' },
  /** Whoever makes a banner appear already sounds. */
  banner: { sound: 'silent', motion: 'css' },
  /** The connection is lost, and it is back. */
  offline: { sound: 'missing' },
  online: { sound: 'missing' },
} as const satisfies Readonly<Record<string, ScreenCard>>;
export type ScreenMoment = keyof typeof SCREEN_CARDS;
