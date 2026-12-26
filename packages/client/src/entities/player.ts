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
  light: { radius: 88, color: 0xffe2aa, night: 0.95, halo: 0, up: 0 },
  sounds: {
    rest: 'silent',
    // Again and again while they walk.
    walk: 'step',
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
