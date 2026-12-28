import { Deed, Phase, type CropKind } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { PLAYER_COLORS } from '../art/drawings.ts';
import {
  dash,
  getUp,
  jump,
  kneel,
  lie,
  pour,
  pull,
  recoil,
  still,
  stoop,
  swing,
  topple,
  waddle,
} from '../render/clips.ts';
import type { Act, Bearing, DeedCard, DeedCards, PlayerCard } from './card.ts';
import { CROP_CARDS } from './index.ts';

/** What is known of a player at the moment that is drawn. */
export interface Body {
  downed: boolean;
  absent: boolean;
  dashT: number;
  moving: boolean;
}

/** Whoever helps does it by standing there: on the move, their steps are what is seen. */
export function bearingOf({ downed, absent, dashT, moving }: Body, helping: boolean, phase: number): Bearing {
  if (downed) return 'down';
  if (absent) return 'away';
  if (dashT > 0) return 'dash';
  if (moving) return 'walk';
  if (helping) return 'help';
  return phase === Phase.Won ? 'cheer' : phase === Phase.Lost ? 'grieve' : 'rest';
}

/** One for each place in the team. */
export const PLAYER_CARDS: readonly PlayerCard[] = PLAYER_COLORS.map((color, id) => ({
  color: parseInt(color.slice(1), 16),
  clips: {
    rest: { sprite: `player${id}`, motion: still },
    walk: { sprite: `player${id}`, motion: waddle },
    dash: { sprite: `player${id}`, motion: dash },
    down: { sprite: `player${id}`, motion: lie },
    help: { sprite: `player${id}`, motion: kneel },
    away: { sprite: `player${id}`, motion: still },
    cheer: { sprite: `player${id}`, motion: jump },
    grieve: { sprite: `player${id}`, motion: still },
  },
  light: { radius: 88, color: 0xffe2aa, night: 0.95, halo: 0, up: 0 },
  sounds: {
    rest: 'silent',
    // Again and again while they walk.
    walk: 'step',
    // Starting to dash and falling already sound.
    dash: 'silent',
    down: 'silent',
    help: 'missing',
    // Going away already sounds.
    away: 'silent',
    // The end of the journey already sounds.
    cheer: 'silent',
    grieve: 'silent',
  },
}));

/** For what happens at a place, which has its own event with what is seen and heard there. */
const AT_ITS_PLACE = { show: null, clip: null, sound: 'silent' } as const;

export const DEED_CARDS: DeedCards = {
  Fire: { gesture: { motion: recoil, ticks: 6 }, show: null, sound: 'shoot' },
  // Its bearing shows it for as long as it lasts.
  Dash: { gesture: null, show: null, clip: null, sound: 'dash' },
  Plant: { gesture: { motion: stoop, ticks: 6 }, ...AT_ITS_PLACE },
  Water: { gesture: { motion: pour, ticks: 8 }, ...AT_ITS_PLACE },
  Harvest: { gesture: { motion: pull, ticks: 7 }, ...AT_ITS_PLACE },
  Feed: { gesture: { motion: swing, ticks: 6 }, ...AT_ITS_PLACE },
  Fall: { gesture: { motion: topple, ticks: 6 }, ...AT_ITS_PLACE },
  Rise: { gesture: { motion: getUp, ticks: 8 }, ...AT_ITS_PLACE },
};
const BY_DEED = new Map<number, DeedCard>(
  (Object.keys(DEED_CARDS) as (keyof DeedCards)[]).map((name) => [Deed[name], DEED_CARDS[name]]),
);

/** Undefined if they have not done anything for a while. */
export const deedCard = (deed: Deed, crop: CropKind): DeedCard | undefined =>
  deed === Deed.Use ? CROP_CARDS[crop].use : BY_DEED.get(deed);

/** Where they aim, as the cards of what they do read it. */
export const aimByte = (aim: number): number => Math.round(((aim + Math.PI) / (Math.PI * 2)) * 255) & 255;

/** And back. */
export const aimOf = (byte: number): number => (byte / 255) * Math.PI * 2 - Math.PI;

/** Over whatever they are doing when a blow reaches them. Its event says the rest. */
export const PLAYER_HURT: { clip?: ClipName | null } = {};

/** Those who come into the game, leave it, lose the connection and come back. Seen from the others. */
export const COMINGS = {
  join: { show: null, sound: 'missing' },
  leave: { show: null, sound: 'missing' },
  lost: { show: null, sound: 'missing' },
  back: { show: null, sound: 'missing' },
} as const satisfies Record<string, Act>;
