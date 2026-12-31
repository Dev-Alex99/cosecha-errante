import { Boon, Upgrade, type BoonId, type UpgradeId } from '@ce/shared';
import { compost } from './boons/compost.ts';
import { deepBarn } from './boons/deep-barn.ts';
import { extraBed } from './boons/extra-bed.ts';
import { liveLanterns } from './boons/live-lanterns.ts';
import { strongRoots } from './boons/strong-roots.ts';
import { well } from './boons/well.ts';
import type { BoonCard, UpgradeCard } from './card.ts';
import { bigRation } from './upgrades/big-ration.ts';
import { goodHand } from './upgrades/good-hand.ts';
import { hardGrain } from './upgrades/hard-grain.ts';
import { heavyPulp } from './upgrades/heavy-pulp.ts';
import { longEmber } from './upgrades/long-ember.ts';
import { patience } from './upgrades/patience.ts';

// What the team and each player choose while they play. It arrives apart (parts/choices.ts): nobody chooses anything in
// the first moments of a game.

/** Those that a game offers: the one of the tests has none. */
export type OfferedId = Exclude<UpgradeId, typeof Upgrade.Trial>;
export const UPGRADE_CARDS: Readonly<Record<OfferedId, UpgradeCard>> = {
  [Upgrade.HardGrain]: hardGrain,
  [Upgrade.LongEmber]: longEmber,
  [Upgrade.HeavyPulp]: heavyPulp,
  [Upgrade.GoodHand]: goodHand,
  [Upgrade.Patience]: patience,
  [Upgrade.BigRation]: bigRation,
};

export const BOON_CARDS: Readonly<Record<BoonId, BoonCard>> = {
  [Boon.ExtraBed]: extraBed,
  [Boon.DeepBarn]: deepBarn,
  [Boon.LiveLanterns]: liveLanterns,
  [Boon.StrongRoots]: strongRoots,
  [Boon.Compost]: compost,
  [Boon.Well]: well,
};
