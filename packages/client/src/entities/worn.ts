import { Guest, Upgrade, type GuestId, type RunState, type UpgradeId } from '@ce/shared';
import { seen, type Clip } from '../render/clips.ts';

/** What is seen on whoever has an upgrade of the workshop, or goes as somebody of the inn. The hat says who they are. */
export interface Worn {
  clip: Clip;
  /** `chest`: in front of them, and not seen from behind. */
  at: 'back' | 'hip' | 'chest';
}
/** Each one that the workshop makes has its own. */
export const WORN: Readonly<Partial<Record<UpgradeId, Worn>>> = {
  [Upgrade.SlowFire]: { clip: seen('gear.pot'), at: 'hip' },
  [Upgrade.OakSling]: { clip: seen('gear.sling'), at: 'back' },
  [Upgrade.TightCob]: { clip: seen('gear.belt'), at: 'hip' },
  [Upgrade.WickPumpkin]: { clip: seen('gear.lantern'), at: 'hip' },
  [Upgrade.WildSeed]: { clip: seen('gear.sprig'), at: 'back' },
  [Upgrade.Seasoning]: { clip: seen('gear.pouch'), at: 'hip' },
  [Upgrade.WaterTears]: { clip: seen('gear.can'), at: 'hip' },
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
};

/** Over what a guest carries there is only room for one thing more: the last that the workshop gave them. */
export function wornBy({ guest, upgrades }: Pick<RunState['players'][number], 'guest' | 'upgrades'>): readonly Worn[] {
  const made = upgrades.flatMap((id) => WORN[id] ?? []),
    carried = CARRIED[guest];
  return carried.length === 0 ? made : [...carried, ...made.slice(-1)];
}
