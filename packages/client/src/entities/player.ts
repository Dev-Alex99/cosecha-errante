import type { PlayerView } from '@ce/shared';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { dash, lie, still, waddle } from '../render/clips.ts';
import type { Bearing, PlayerActs, PlayerCard } from './card.ts';

export function bearingOf({ downed, dashT, moving }: PlayerView): Bearing {
  if (downed) return 'down';
  if (dashT > 0) return 'dash';
  return moving ? 'walk' : 'rest';
}

/** One for each place in the team. */
export const PLAYER_CARDS: readonly PlayerCard[] = PLAYER_COLORS.map((color, id) => ({
  color: parseInt(color.slice(1), 16),
  clips: {
    rest: { sprite: `player${id}`, motion: still },
    walk: { sprite: `player${id}`, motion: waddle },
    dash: { sprite: `player${id}`, motion: dash },
    down: { sprite: `player${id}`, motion: lie },
  },
  light: { radius: 62, color: 0xffd9a0, day: 0, night: 0.75, up: 4 },
  sounds: {
    rest: 'silent',
    walk: 'missing',
    // The act and the events already sound.
    dash: 'silent',
    down: 'silent',
  },
}));

export const PLAYER_ACTS: PlayerActs = {
  Fire: { show: null, sound: 'shoot' },
  // Its clip is that of dashing.
  Dash: { show: null, clip: null, sound: 'dash' },
};
