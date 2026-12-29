import { Deed, Phase, type CropKind } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { PLAYER_COLORS } from '../art/drawings.ts';
import { play, seen } from '../render/clips.ts';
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
export const PLAYER_CARDS: readonly PlayerCard[] = PLAYER_COLORS.map((color) => ({
  color: parseInt(color.slice(1), 16),
  clips: {
    rest: seen('player.rest'),
    walk: seen('player.walk'),
    dash: seen('player.dash'),
    down: play('player.down'),
    help: seen('player.help'),
    away: play('player.away'),
    cheer: play('player.cheer'),
    grieve: play('player.grieve'),
  },
  light: { radius: 88, color: 0xffe2aa, night: 0.95, halo: 0, up: 0 },
  sounds: {
    rest: 'silent',
    // Again and again while they walk.
    walk: 'step',
    // Starting to dash and falling already sound.
    dash: 'silent',
    down: 'silent',
    help: 'help',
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
  Fire: { gesture: seen('player.fire'), show: null, sound: 'shoot' },
  // Its bearing shows it for as long as it lasts.
  Dash: { gesture: null, show: null, clip: null, sound: 'dash' },
  Plant: { gesture: seen('player.plant'), ...AT_ITS_PLACE },
  Water: { gesture: seen('player.water'), ...AT_ITS_PLACE },
  Harvest: { gesture: seen('player.harvest'), ...AT_ITS_PLACE },
  Feed: { gesture: seen('player.feed'), ...AT_ITS_PLACE },
  Fall: { gesture: play('player.fall'), ...AT_ITS_PLACE },
  Rise: { gesture: play('player.rise'), ...AT_ITS_PLACE },
};
const BY_DEED = new Map<number, DeedCard>(
  (Object.keys(DEED_CARDS) as (keyof DeedCards)[]).map((name) => [Deed[name], DEED_CARDS[name]]),
);

/** Undefined if they have not done anything for a while. */
export const deedCard = (deed: Deed, crop: CropKind): DeedCard | undefined =>
  deed === Deed.Use ? CROP_CARDS[crop].use : BY_DEED.get(deed);

/** The shape of each one, in the order of the team: on their hat, on the ground and in the list. */
export const MARK: ClipName = 'player.mark';
export const RING: ClipName = 'player.ring';

/** Where they aim, as the cards of what they do read it. */
export const aimByte = (aim: number): number => Math.round(((aim + Math.PI) / (Math.PI * 2)) * 255) & 255;

/** And back. */
export const aimOf = (byte: number): number => (byte / 255) * Math.PI * 2 - Math.PI;

/** Over whatever they are doing when a blow reaches them. Its event says the rest. */
export const PLAYER_HURT: { clip: ClipName } = { clip: 'player.hurt' };

/** Whoever has just taken an upgrade: everybody sees it. */
export const UPGRADED: Act = { show: null, clip: 'sap.taken', sound: 'upgrade' };

/** Those who come into the game, leave it, lose the connection and come back. Seen from the others. */
export const COMINGS = {
  join: { show: null, clip: 'player.join', sound: 'join' },
  leave: { show: null, clip: 'player.leave', sound: 'leave' },
  lost: { show: null, clip: 'player.lost', sound: 'leave' },
  back: { show: null, clip: 'player.back', sound: 'join' },
} as const satisfies Record<string, Act>;
