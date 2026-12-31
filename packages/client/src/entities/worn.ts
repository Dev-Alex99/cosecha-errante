import { Upgrade, type UpgradeId } from '@ce/shared';
import { seen, type Clip } from '../render/clips.ts';

/** What is seen of an upgrade of the workshop on whoever has it. The hat says who they are. */
export interface Worn {
  clip: Clip;
  at: 'back' | 'hip';
}
/** Each one that the workshop makes has its own. */
export const WORN: Readonly<Partial<Record<UpgradeId, Worn>>> = {
  [Upgrade.SlowFire]: { clip: seen('gear.pot'), at: 'hip' },
  [Upgrade.OakSling]: { clip: seen('gear.sling'), at: 'back' },
};
