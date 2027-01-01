import {
  Crop,
  Feat,
  Guest,
  Upgrade,
  type CropKind,
  type FeatId,
  type GuestId,
  type RunState,
  type UpgradeId,
} from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import { play, seen, type Clip } from '../render/clips.ts';

/** What is seen on whoever has an upgrade of the workshop, or goes as somebody of the inn. The hat says who they are. */
export interface Worn {
  clip: Clip;
  /** `chest`: in front of them, and not seen from behind. `hat`: on top of it, wherever it goes. */
  at: 'back' | 'hip' | 'chest' | 'hat';
  /** From behind something else covers it. */
  covered?: true;
  /** Of what they push, with that crop on top. Meanwhile it is not on them: null if something else of it shows that. */
  loaded?: Readonly<Record<CropKind, Clip>> | null;
}
const SLING: Worn = { clip: seen('gear.sling'), at: 'back' };
const LOADED = {
  [Crop.Corn]: seen('barrow.corn'),
  [Crop.Chili]: seen('barrow.chili'),
  [Crop.Pumpkin]: seen('barrow.pumpkin'),
  [Crop.Onion]: seen('barrow.onion'),
} as const;
/** Each one that the workshop makes has its own. */
export const WORN: Readonly<Partial<Record<UpgradeId, Worn>>> = {
  [Upgrade.SlowFire]: { clip: seen('gear.pot'), at: 'hip' },
  [Upgrade.OakSling]: SLING,
  [Upgrade.TightCob]: { clip: seen('gear.belt'), at: 'hip' },
  [Upgrade.WickPumpkin]: { clip: seen('gear.lantern'), at: 'hip' },
  [Upgrade.WildSeed]: { clip: seen('gear.sprig'), at: 'back' },
  [Upgrade.Seasoning]: { clip: seen('gear.pouch'), at: 'hip' },
  [Upgrade.Barrow]: { clip: seen('gear.wheel'), at: 'hip', loaded: LOADED },
};
/** Who each one goes as. All of it has a piece of the colour of the player, because it covers part of the one they had. */
export const CARRIED: Readonly<Record<GuestId, readonly Worn[]>> = {
  [Guest.Usual]: [],
  [Guest.Singer]: [
    { clip: seen('guest.guitar'), at: 'back' },
    { clip: { clip: 'guest.band', pace: 'time', front: 'guest.bandFront' }, at: 'chest' },
  ],
  [Guest.Muleteer]: [
    { clip: seen('guest.load'), at: 'back' },
    { clip: { clip: 'guest.straps', pace: 'time', front: 'guest.strapsFront' }, at: 'chest' },
  ],
  [Guest.Goatherd]: [
    { clip: seen('guest.crook'), at: 'back' },
    { clip: { clip: 'guest.fleece', pace: 'time', front: 'guest.fleeceFront' }, at: 'chest' },
  ],
  [Guest.Glutton]: [
    { clip: seen('guest.pot'), at: 'back' },
    { clip: { clip: 'guest.napkin', pace: 'time', front: 'guest.napkinFront' }, at: 'chest' },
  ],
};

/** What else there is of it on whoever has nothing on their back. */
const BEHIND: typeof WORN = { [Upgrade.Barrow]: { clip: seen('gear.barrow'), at: 'back', loaded: null } };

/** `tones`: those of its flower, from the shade to the light. */
export interface Hat extends Worn {
  name: string;
  tones: readonly string[];
}
/** On top of the hat of always, what the group has won. It hides neither the shape nor the band that say who each one is. */
export const HATS: Readonly<Record<FeatId, Hat>> = {
  [Feat.Queen]: { clip: seen('hat.antennae'), at: 'hat', name: 'Antenas', tones: RAMPS.tick },
  [Feat.Ember]: { clip: play('hat.embers'), at: 'hat', name: 'Brasas', tones: RAMPS.lava },
  [Feat.Hunger]: { clip: seen('hat.antlers'), at: 'hat', name: 'Astas', tones: RAMPS.shell },
  [Feat.Journey]: { clip: seen('hat.flowers'), at: 'hat', name: 'Flores', tones: RAMPS.blossom },
  [Feat.Asleep]: { clip: seen('hat.crow'), at: 'hat', name: 'Cuervo', tones: RAMPS.basalt },
  [Feat.Standing]: { clip: seen('hat.feather'), at: 'hat', name: 'Pluma', tones: RAMPS.stream },
  [Feat.Late]: { clip: seen('hat.husk'), at: 'hat', name: 'Mazorca', tones: RAMPS.corn },
  [Feat.Whole]: { clip: seen('hat.hen'), at: 'hat', name: 'Gallina', tones: RAMPS.linen },
};

/** Behind what these two carry, the oak sling is only seen by its ends. */
const SLING_BEHIND: Worn = { ...SLING, covered: true };
const BROAD: ReadonlySet<GuestId> = new Set([Guest.Goatherd, Guest.Glutton]);

/** Over what a guest carries there is only room for one thing more: the last that the workshop gave them. */
export function wornBy({
  guest,
  upgrades,
  hat,
}: Pick<RunState['players'][number], 'guest' | 'upgrades' | 'hat'>): readonly Worn[] {
  const made = upgrades.flatMap((id) =>
      id === Upgrade.OakSling && BROAD.has(guest) ? SLING_BEHIND : (WORN[id] ?? []),
    ),
    carried = CARRIED[guest],
    worn =
      carried.length === 0 ? [...upgrades.flatMap((id) => BEHIND[id] ?? []), ...made] : [...carried, ...made.slice(-1)];
  return hat === null ? worn : [...worn, HATS[hat]];
}
