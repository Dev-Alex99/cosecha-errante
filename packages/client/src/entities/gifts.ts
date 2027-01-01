import { Biome, Boon, Upgrade, type BiomeId, type BoonId, type UpgradeId } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import { RAMPS } from '../art/palette.ts';
import type { Backdrop } from '../growth/print.ts';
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
import { longCry } from './upgrades/long-cry.ts';
import { longEmber } from './upgrades/long-ember.ts';
import { oakSling } from './upgrades/oak-sling.ts';
import { patience } from './upgrades/patience.ts';
import { seasoning } from './upgrades/seasoning.ts';
import { slowFire } from './upgrades/slow-fire.ts';
import { tightCob } from './upgrades/tight-cob.ts';
import { waterTears } from './upgrades/water-tears.ts';
import { wickPumpkin } from './upgrades/wick-pumpkin.ts';
import { wildSeed } from './upgrades/wild-seed.ts';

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
  [Upgrade.LongCry]: longCry,
  [Upgrade.SlowFire]: slowFire,
  [Upgrade.OakSling]: oakSling,
  [Upgrade.TightCob]: tightCob,
  [Upgrade.WickPumpkin]: wickPumpkin,
  [Upgrade.WildSeed]: wildSeed,
  [Upgrade.Seasoning]: seasoning,
  [Upgrade.WaterTears]: waterTears,
};

export const BOON_CARDS: Readonly<Record<BoonId, BoonCard>> = {
  [Boon.ExtraBed]: extraBed,
  [Boon.DeepBarn]: deepBarn,
  [Boon.LiveLanterns]: liveLanterns,
  [Boon.StrongRoots]: strongRoots,
  [Boon.Compost]: compost,
  [Boon.Well]: well,
};

/** What the card of a land says and shows when the team chooses where to go from the village. */
interface RoadCard extends Backdrop {
  icon: ClipName;
  /** What its rule is for whoever takes a farm there. */
  means: string;
}
export const ROAD_CARDS: Readonly<Record<BiomeId, RoadCard>> = {
  [Biome.Forest]: {
    icon: 'road.forest',
    means: '',
    sky: [RAMPS.locust[3], RAMPS.locust[4], RAMPS.linen[4]],
    floor: RAMPS.spring,
    earth: RAMPS.soil[2],
  },
  [Biome.Volcano]: {
    icon: 'road.volcano',
    means: ': repones antes, pero no esperan',
    sky: RAMPS.skin.slice(1),
    floor: RAMPS.ash,
    earth: RAMPS.basalt[2],
  },
  [Biome.Ice]: {
    icon: 'road.ice',
    means: ': tardas en reponer, pero te esperan',
    sky: [RAMPS.wing[1], RAMPS.ice[3], RAMPS.wing[2]],
    floor: RAMPS.snow,
    earth: RAMPS.ice[2],
  },
};
