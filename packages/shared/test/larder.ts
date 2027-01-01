import {
  atNightfall,
  dayOfStretch,
  BARN,
  BEAST,
  Boon,
  CORN_SHOT,
  CROPS,
  Crop,
  DAY_TICKS,
  DT,
  RESTLESS_MULT,
  SHOTS,
  Shot,
  Stage,
  UPGRADES,
  Upgrade,
  computeStats,
  hunger,
  Leg,
  nightBudget,
  paceOf,
  sec,
  untilNightfall,
  type BiomeId,
  type BoonId,
  type CropDef,
  type CropKind,
  type Player,
  type UpgradeId,
  type World,
} from '../src/index.ts';
import { canBeBroken } from './bot.ts';
import { emptyPlot } from '../src/systems/plots.ts';
import type { Policy } from './strategies.ts';
import { hasRoom, needsThorns } from './turnips.ts';
import { hypot } from '../src/hypot.ts';

// What the team has, what it gives to the beast and what it will lack.

/** Seconds that a plant takes from whoever looks after it: walking to it, planting, watering and harvesting. Measured: from 3.4 to 5.5. */
const CARE = 4;
/** Life that the beast must have lost to give it a pumpkin for that. */
const HURT = 20;
/** The same to call it bitten, and how close to its heart somebody already bites it. */
const BITTEN = 40;
const AT_HEART = 60;
/** What each second of haste adds to the journey, at most. */
const GAINED = BEAST.wellFedSpeed * (BEAST.hasteSpeed - 1);
/** Units of chilli to keep for the night, besides those that break the nests. */
const FLAMES = 2;
/** Seconds of food that `missing` plants for. */
const FORESEEN = 60;
/** Units that the team wants among the store and what grows, with one player and for each of the others, in usual stores. */
const PLANNED = { one: 1.95, more: 1.05 };
/** What the first thing that breaks a nest is worth, as a part of all that the team lacks. */
const KEY = 0.04;

export const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
/** They keep every onion for one thing. */
const SAVES: readonly Policy['gives'][] = ['onion', 'dusk', 'sobs'];
/** Whoever makes the most of what the beast is given is the one who feeds it, if they can. */
export const rationOf = (w: World): number =>
  Math.max(1, ...[...w.players.values()].filter((p) => !p.absent && !p.downed).map((p) => w.statsOf(p.id).ration));
export const storedFood = (w: World): number => sum(CROPS.map((c, i) => c.food * w.stock[i])) * rationOf(w);
const chiliToKeep = (w: World): number => (w.night ? 0 : w.enemies.filter(canBeBroken).length) + FLAMES;
/** How long the beast lasts with what there is. Anyone sees it in the two bars. */
export const secondsOfFood = (w: World): number => (w.food + storedFood(w)) / hunger(w.activePlayers());

/**
 * It will not be at the pass when the coming night falls, but it may if it hurries from now until then. It is what the
 * mark on the bar of the journey shows.
 */
export function isLate(w: World): boolean {
  const left = leftAtNightfall(w);
  return w.leg === Leg.Road && w.food > 0 && left > 0 && left < untilNightfall(w.night, w.clock) * DT * GAINED;
}
/** What it will lack to be at the pass when the coming night falls. */
const leftAtNightfall = (w: World): number =>
  BEAST.journey - atNightfall(w.distance, w, w.activePlayers(), untilNightfall(w.night, w.clock));
/** The coming night brings a boss. */
const facesBoss = (w: World): boolean => w.leg !== Leg.Road || leftAtNightfall(w) <= 0;

/** What it would give it now, or null if there is nothing that it wants to give. */
export function meal(w: World, policy: Policy, fighting: boolean): CropKind | null {
  const { gives } = policy;
  const { stock } = w;
  if (gives === 'corn') return stock[Crop.Corn] > 0 ? Crop.Corn : null;
  if (gives === 'chili' && stock[Crop.Chili] > 0) return Crop.Chili;
  const saves = SAVES.includes(gives);
  if (saves && isTreat(w, policy, Crop.Onion)) return Crop.Onion;
  // With little food left, whatever there is will do.
  if (gives === 'thorns' && isTreat(w, policy, Crop.Turnip)) return Crop.Turnip;
  const chooses = (gives === 'adapt' || gives === 'thorns' || saves) && w.food > BEAST.foodMax / 3;
  if (chooses) {
    if (stock[Crop.Pumpkin] > 0 && w.beastHp <= BEAST.hp - HURT) return Crop.Pumpkin;
    if (isTreat(w, policy, Crop.Onion)) return Crop.Onion;
    if (isTreat(w, policy, Crop.Turnip)) return Crop.Turnip;
    if (stock[Crop.Chili] > chiliToKeep(w) && !fighting && isLate(w)) return Crop.Chili;
  }
  const keepsChili = chooses || gives === 'mild';
  // Whatever there is most of, and pumpkins before the rest: they feed the most with a single action.
  const value = CROPS.map((c, i) =>
    (i === Crop.Chili && keepsChili) || (i === Crop.Onion && saves)
      ? 0
      : c.food * Math.min(4, stock[i]) * (i === Crop.Pumpkin ? 1.5 : 1),
  );
  const most = Math.max(...value);
  return most > 0 ? (value.indexOf(most) as CropKind) : null;
}

/** Whether it is worth going to its mouth for what that crop does, and not only for the food. */
export function isTreat(w: World, { gives }: Policy, crop: CropKind): boolean {
  if (crop === Crop.Turnip) {
    if (w.stock[crop] === 0 || w.leg === Leg.Village) return false;
    if (gives === 'thorns') return w.night && hasRoom(w);
    return gives === 'adapt' && needsThorns(w);
  }
  if (crop === Crop.Onion) {
    if (w.stock[crop] === 0) return false;
    if (gives === 'dusk') return w.leg !== Leg.Village && !w.night && w.clock > DAY_TICKS - sec(14);
    // One after another: whoever feeds it needs a moment.
    if (gives === 'sobs') return w.leg !== Leg.Village && w.night && w.tearful < sec(1.5);
    const dry = w.plots.filter((plot) => plot.stage === Stage.Dry && !plot.frozen).length;
    if (gives === 'onion') return dry > 0;
    return gives === 'adapt' && (dry >= RAIN || (isDusk(w) && w.tearful <= BEAST.tearfulMax - CRIES));
  }
  return gives === 'chili' && crop === Crop.Chili && w.haste < BEAST.hasteMax - (CROPS[crop].effect?.haste ?? 0);
}

/** Units of each crop in the store, and those that will come from what already grows. */
const unitsAhead = (w: World): number[] =>
  CROPS.map(({ yield: units }, crop) => {
    const growing = w.plots.filter((plot) => plot.stage !== Stage.Empty && plot.crop === crop).length;
    return w.stock[crop] + growing * units;
  });

/** Whether what threatens the beast is what bites it: it has lost a good part of its life, or somebody is at its heart. */
const isBitten = (w: World): boolean =>
  w.beastHp < BEAST.hp - BITTEN || w.enemies.some(({ x, y }) => hypot(x, y) < AT_HEART);

/** With so many of the farm, a weapon starts to be worth as much as another one: until then, they pay every day left. */
const FARM_FIRST = 2;
/** Of those on offer, one for the farm, and a weapon if it already has some of those and the beast is bitten. Null, none. */
export function choose(
  w: World,
  { upgrades, crafts }: Policy,
  { offer: all, upgrades: has }: Player,
): UpgradeId | null {
  if (upgrades === 'never') return null;
  const crafted = all.find((id) => UPGRADES[id].crafted !== undefined);
  if (crafts === 'always' && crafted !== undefined) return crafted;
  const offer = crafts === 'never' ? all.filter((id) => id !== crafted) : all;
  const hungry = 1 - Math.min(1, secondsOfFood(w) / FORESEEN);
  const family = upgrades !== 'adapt' ? upgrades : has.length >= FARM_FIRST && isBitten(w) ? 'weapon' : 'farm';
  const units = unitsAhead(w);
  /** That of the crop the team has most to shoot. On the farm: more food out of each unit, more units or more time. */
  const worth = (id: UpgradeId): number => {
    const { crop } = UPGRADES[id];
    if (crop !== undefined) return units[crop] * HARM[crop];
    // It is for whoever has little to shoot.
    if (id === Upgrade.OakSling)
      return (
        Math.max(...units.map((many, i) => many * HARM[i as CropKind])) *
        (1 - w.stock.reduce((a, b) => a + b) / w.shell().barn)
      );
    if (id === Upgrade.BigRation) return hungry;
    const free = w.room() / w.shell().barn;
    return id === Upgrade.Patience ? 1 - free : free;
  };
  const own = offer.filter((id) => UPGRADES[id].family === family),
    // With none of those left, any other is better than nothing: but not for whoever only wants one kind.
    from = own.length > 0 || upgrades !== 'adapt' ? own : offer;
  return from.length === 0 ? null : from.reduce((best, id) => (worth(id) > worth(best) ? id : best));
}

/**
 * What the shell needs. Somebody bites its heart: that they do it less, or that they take longer to get there. There is
 * no food left over: that more grows. Neither: room to keep what there is.
 */
export function chooseBoon(w: World, { boon }: Policy): BoonId {
  const { choice } = w;
  if (boon !== 'adapt' && choice.includes(boon)) return boon;
  const hungry = secondsOfFood(w) < FORESEEN;
  const { ExtraBed, DeepBarn, LiveLanterns, StrongRoots, Compost, Well } = Boon;
  const wants = [
    ...(isBitten(w) ? [StrongRoots, LiveLanterns] : []),
    ...(hungry ? [ExtraBed, Compost, DeepBarn, Well] : [DeepBarn, ExtraBed]),
  ];
  return wants.find((id) => choice.includes(id)) ?? choice[0];
}

/** Where to go from the village. */
export function chooseRoad(w: World, roads: readonly BiomeId[], { road }: Policy): BiomeId {
  return road !== 'adapt' && roads.includes(road) ? road : roads[0];
}

/** What each enemy that the grains go through adds to what corn does, of its part, if there is always another behind. */
const BEHIND = (CORN_SHOT.core / CORN_SHOT.pellets) * SHOTS[Shot.HardKernel].keeps!;
/** What a unit of each crop does to the enemies, more or less, without upgrades. */
const HARM = { [Crop.Corn]: 28, [Crop.Chili]: 15, [Crop.Pumpkin]: 55, [Crop.Onion]: 70, [Crop.Turnip]: 35 };
/** Those that break a nest. */
const OPENS: readonly number[] = [Crop.Chili, Crop.Pumpkin, Crop.Turnip];
/** Dry plots with which an onion is better given than thrown. */
const RAIN = 3;
const CRIES = CROPS[Crop.Onion].effect?.weeps?.lasts ?? 0;
/** When nobody has time to look after its hunger. */
const isDusk = (w: World): boolean => w.leg !== Leg.Village && (w.night || w.clock > DAY_TICKS - sec(14));
/** Onions that a team has use for in a night, and for each player: two clouds do no more than one. */
const CLOUDS = { team: 6, each: 2, night: 8 };
/** The same for turnips: more of them only take the room of what feeds. */
const DECOYS = { team: 2, each: 1 };
/** Life of an enemy for each point of the budget of a night, and the part of it that the crops should take. */
const LIFE_PER_COST = 24;
const CROPS_SHARE = 0.5;

/**
 * What the team will lack first, counting what already grows: food for a minute, weapons for the coming night, or what
 * breaks the nests.
 */
export function missing(w: World, { nests, gives, shuns }: Policy): CropKind {
  // What it never gives is planted to shoot it, and the chilli of whoever gives it all, only for that. The chilli that would
  // not make it arrive before is not food either: it is kept to shoot it.
  const keepsChili = gives === 'mild' || ((gives === 'adapt' || SAVES.includes(gives)) && !isLate(w));
  const never = (crop: number): boolean =>
    (gives === 'corn' && crop !== Crop.Corn) || (keepsChili && crop === Crop.Chili);
  const feeds = CROPS.map(({ food }, crop) => (never(crop) ? 0 : food * rationOf(w)));
  const team = [...w.players.values()].filter((p) => !p.absent);
  // A team whose grains go through has more use for them.
  const through = sum(team.map(({ upgrades }) => computeStats(upgrades).kernelHits - 1)) / team.length;
  const corn = 1 + through * BEHIND;
  const harms = CROPS.map((_, crop) =>
    gives === 'chili' && crop === Crop.Chili ? 0 : HARM[crop as CropKind] * (crop === Crop.Corn ? corn : 1),
  );
  const units = unitsAhead(w);
  const players = w.activePlayers();
  const cries = gives === 'dusk' || gives === 'sobs' ? CLOUDS.night : 0;
  if (units[Crop.Onion] >= CLOUDS.team + CLOUDS.each * players + cries) harms[Crop.Onion] = 0;
  // What bites a turnip gets hurt, but a boss hardly notices it.
  if (facesBoss(w) || units[Crop.Turnip] >= DECOYS.team + DECOYS.each * players) harms[Crop.Turnip] = 0;
  // Whoever wants to spend the night without hunger plants for all of it first.
  if (units[Crop.Onion] < cries) return Crop.Onion;
  const food = (w.food + sum(feeds.map((food, i) => food * units[i]))) / (FORESEEN * hunger(players));
  const life = nightBudget(dayOfStretch(w), players, w.difficulty, w.stretch) * LIFE_PER_COST * CROPS_SHARE;
  const harm = sum(units.map((n, crop) => n * harms[crop])) / life;
  const lack = (have: number): number => Math.max(0.05, 1 - have / 2);
  // At night, those of the next day.
  const shut = w.enemies.filter(canBeBroken).length || players;
  const keys = sum(OPENS.map((crop) => units[crop])) / shut;
  const breaks = (crop: number): number => (nests === 'never' || !OPENS.includes(crop) ? 0 : (KEY * lack(keys)) / shut);
  const slow = 1 / paceOf(w, Stage.Growing);
  // The longer they take to grow, the more is spent meanwhile. More room keeps more, but nobody spends it faster.
  const planned = (BARN * (PLANNED.one + PLANNED.more * (players - 1)) + w.shell().barn - BARN) * slow;
  const free = Math.max(1, planned - sum(units));
  /** How long each harvest keeps the plot and whoever looks after it. The restless plant takes longer and gives twice as much. */
  const keeps = ({ grow, ripe }: CropDef, crop: number): number => {
    const wait = ripe / paceOf(w, Stage.Ripe, { ...emptyPlot(), crop: crop as CropKind });
    return Math.min(grow * slow + sec(CARE), (grow * slow + wait + sec(CARE)) / RESTLESS_MULT);
  };
  const value = CROPS.map(
    (c, crop) =>
      (Math.min(free, c.yield) *
        ((lack(food) * feeds[crop]) / hunger(players) / FORESEEN + (lack(harm) * harms[crop]) / life + breaks(crop))) /
      keeps(c, crop),
  );
  return w.seeds.filter((crop) => crop !== shuns).reduce((best, crop) => (value[crop] > value[best] ? crop : best));
}
