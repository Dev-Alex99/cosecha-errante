import {
  atNightfall,
  BARN,
  BEAST,
  CORN_SHOT,
  CROPS,
  Crop,
  ENEMIES,
  NESTS,
  NIGHT_TICKS,
  Nest,
  PLOTS,
  Stage,
  Upgrade,
  computeStats,
  hunger,
  nightBudget,
  sec,
  untilNightfall,
  type CropKind,
  type NestDef,
  type Player,
  type UpgradeId,
  type World,
} from '../src/index.ts';
import { canBeBroken } from './bot.ts';
import type { Policy } from './strategies.ts';

// What the team has, what it gives to the beast and what it will lack.

const NEST = ENEMIES[Nest.Nest] as NestDef;

/** Seconds that a plant takes from whoever looks after it: walking to it, planting, watering and harvesting. Measured: from 3.4 to 5.5. */
const CARE = 4;
/** Life that the beast must have lost to give it a pumpkin for that. */
const HURT = 20;
/** Units of chilli to keep for the night, besides those that break the nests. */
const FLAMES = 2;
/** Seconds of food that `missing` plants for. */
const FORESEEN = 60;

export const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const storedFood = (w: World): number => sum(CROPS.map((c, i) => c.food * w.stock[i]));
const chiliToKeep = (w: World): number => (w.night ? 0 : w.enemies.filter(canBeBroken).length) + FLAMES;
/** How long the beast lasts with what there is. Anyone sees it in the two bars. */
export const secondsOfFood = (w: World): number => (w.food + storedFood(w)) / hunger(w.activePlayers());

/**
 * The coming night falls with the goal less than another night away: hurrying, it may arrive before. It is what the mark
 * on the bar of the journey shows.
 */
export function isLate(w: World): boolean {
  const ticks = untilNightfall(w.night, w.clock);
  const left = BEAST.journey - atNightfall(w.distance, w.food, w.haste, w.activePlayers(), ticks);
  return w.food > 0 && left > 0 && left < NIGHT_TICKS / sec(1);
}

/** What it would give it now, or null if there is nothing that it wants to give. */
export function meal(w: World, { gives }: Policy, fighting: boolean): CropKind | null {
  const { stock } = w;
  if (gives === 'corn') return stock[Crop.Corn] > 0 ? Crop.Corn : null;
  if (gives === 'chili' && stock[Crop.Chili] > 0) return Crop.Chili;
  // With little food left, whatever there is will do.
  const chooses = gives === 'adapt' && w.food > BEAST.foodMax / 3;
  if (chooses) {
    if (stock[Crop.Pumpkin] > 0 && w.beastHp <= BEAST.hp - HURT) return Crop.Pumpkin;
    if (stock[Crop.Chili] > chiliToKeep(w) && !fighting && isLate(w)) return Crop.Chili;
  }
  const keepsChili = chooses || gives === 'mild';
  // Whatever there is most of, and pumpkins before the rest: they feed the most with a single action.
  const value = CROPS.map((c, i) =>
    i === Crop.Chili && keepsChili ? 0 : c.food * Math.min(4, stock[i]) * (i === Crop.Pumpkin ? 1.5 : 1),
  );
  const most = Math.max(...value);
  return most > 0 ? (value.indexOf(most) as CropKind) : null;
}

/** Whether it is worth going to its mouth for what that crop does, and not only for the food. */
export function isTreat(w: World, { gives }: Policy, crop: CropKind): boolean {
  return gives === 'chili' && crop === Crop.Chili && w.haste < BEAST.hasteMax - (CROPS[crop].effect?.haste ?? 0);
}

/** Units of each crop in the store, and those that will come from what already grows. */
const unitsAhead = (w: World): number[] =>
  CROPS.map(({ yield: units }, crop) => {
    const growing = w.plots.filter((plot) => plot.stage !== Stage.Empty && plot.crop === crop).length;
    return w.stock[crop] + growing * units;
  });

/** Those that are shut or, at night, those of the next day. */
const nestsAhead = (w: World): number => w.enemies.filter(canBeBroken).length || w.activePlayers();

/** The crop that each upgrade of a weapon makes better. */
const IMPROVES: Partial<Record<UpgradeId, CropKind>> = {
  [Upgrade.HardGrain]: Crop.Corn,
  [Upgrade.LongEmber]: Crop.Chili,
  [Upgrade.HeavyPulp]: Crop.Pumpkin,
};
/** Of those on offer: what makes keys of the corn there is, or that of the crop the team has most to shoot. Null, none. */
export function choose(w: World, { upgrades, nests }: Policy, p: Player): UpgradeId | null {
  const { offer } = p;
  if (upgrades === 'never' || offer.length === 0) return null;
  const units = unitsAhead(w);
  const opens = cornToOpen({ upgrades: [...p.upgrades, Upgrade.HardGrain] }) * nestsAhead(w);
  if (nests !== 'never' && offer.includes(Upgrade.HardGrain) && units[Crop.Corn] >= opens) return Upgrade.HardGrain;
  const harm = (id: UpgradeId): number => {
    const crop = IMPROVES[id];
    return crop === undefined ? 0 : units[crop] * HARM[crop];
  };
  return offer.reduce((best, id) => (harm(id) > harm(best) ? id : best));
}

/** Units of corn that this player needs to open a nest. None are enough if its grains bounce. */
export function cornToOpen({ upgrades }: Pick<Player, 'upgrades'>, hp = NEST.hp): number {
  const each = (computeStats(upgrades).kernelDamage - NEST.armour) * CORN_SHOT.pellets;
  return each > 0 ? Math.ceil(hp / each) : Infinity;
}

/** What a unit of each crop does to the enemies, more or less, without upgrades. */
const HARM = { [Crop.Corn]: 28, [Crop.Chili]: 35, [Crop.Pumpkin]: 55 };
/** Life of an enemy for each point of the budget of a night, and the part of it that the crops should take. */
const LIFE_PER_COST = 24;
const CROPS_SHARE = 0.5;

/**
 * What the team will lack first, counting what already grows: food for a minute, weapons for the coming night, or what
 * breaks the nests.
 */
export function missing(w: World, { nests, gives }: Policy): CropKind {
  // What it never gives is planted to shoot it, and the chilli of whoever gives it all, only for that.
  const never = (crop: number): boolean =>
    (gives === 'corn' && crop !== Crop.Corn) || (gives === 'mild' && crop === Crop.Chili);
  const feeds = CROPS.map(({ food }, crop) => (never(crop) ? 0 : food));
  const team = [...w.players.values()].filter((p) => !p.absent);
  // A team whose grains hurt more has more use for them.
  const corn = sum(team.map(({ upgrades }) => computeStats(upgrades).kernelDamage)) / team.length / CORN_SHOT.damage;
  const harms = CROPS.map((_, crop) =>
    gives === 'chili' && crop === Crop.Chili ? 0 : HARM[crop as CropKind] * (crop === Crop.Corn ? corn : 1),
  );
  const units = unitsAhead(w);
  const players = w.activePlayers();
  const food = (w.food + sum(feeds.map((food, i) => food * units[i]))) / (FORESEEN * hunger(players));
  const life = nightBudget(w.day, players, w.difficulty) * LIFE_PER_COST * CROPS_SHARE;
  const harm = sum(units.map((n, crop) => n * harms[crop])) / life;
  const lack = (have: number): number => Math.max(0.05, 1 - have / 2);
  const shut = nestsAhead(w);
  const opens = (crop: number): number => (crop === Crop.Corn ? 1 / Math.min(...team.map((p) => cornToOpen(p))) : 1);
  const keys = sum(units.map((n, crop) => n * opens(crop))) / shut;
  const breaks = (crop: number): number => (nests === 'never' ? 0 : (NESTS.share * lack(keys) * opens(crop)) / shut);
  const free = Math.max(1, BARN * (0.6 + 0.7 * players) - sum(units));
  const value = CROPS.map(
    (c, crop) =>
      (Math.min(free, c.yield) *
        ((lack(food) * feeds[crop]) / hunger(players) / FORESEEN + (lack(harm) * harms[crop]) / life + breaks(crop))) /
      // With few plots each, what is scarce is the ground; with many, the hands.
      ((c.grow * players) / PLOTS.length + sec(CARE)),
  );
  return value.indexOf(Math.max(...value)) as CropKind;
}
