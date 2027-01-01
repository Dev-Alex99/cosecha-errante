import {
  Biome,
  Crop,
  Deed,
  ENEMIES,
  Ev,
  Guest,
  LANTERNS,
  PLOTS,
  RUINS,
  SHOTS,
  Stage,
  USUAL_SEEDS,
  isBiome,
  isBoon,
  isBuilding,
  isCrop,
  isFeat,
  isGuest,
  isSeeds,
  isUpgrade,
  isVillage,
  type RunState,
  type Snapshot,
} from '@ce/shared';

const DEEDS: ReadonlySet<number> = new Set(Object.values(Deed));
const EVENTS: ReadonlySet<number> = new Set(Object.values(Ev));
const CROP_EVENTS: ReadonlySet<number> = new Set([
  Ev.Plant,
  Ev.Water,
  Ev.Spill,
  Ev.Harvest,
  Ev.Feed,
  Ev.Awaken,
  Ev.Eaten,
  Ev.Pickup,
  Ev.Bounty,
  Ev.Feast,
  Ev.Spice,
  Ev.Give,
  Ev.Spoils,
  Ev.Toss,
]);

/**
 * Leaves out what this version of the game does not have. The version check already keeps such a server away: this is so
 * that, if it ever fails, something is not seen instead of the game stopping.
 */
export function onlyKnown(s: Snapshot): Snapshot {
  for (const { id, kind, state } of s.enemies.values())
    if (!(kind in ENEMIES && state in ENEMIES[kind].states)) s.enemies.delete(id);
  for (const { id, kind } of s.shots.values()) if (!(kind in SHOTS)) s.shots.delete(id);
  for (const { id, crop } of s.pickups.values()) if (!isCrop(crop)) s.pickups.delete(id);
  for (const p of s.players) {
    if (!isCrop(p.crop)) p.crop = Crop.Corn;
    if (!(DEEDS.has(p.deed) && isCrop(p.deedCrop))) Object.assign(p, { deed: Deed.None, deedCrop: Crop.Corn });
  }
  s.plots.splice(PLOTS.length);
  for (const p of s.plots)
    if (!isCrop(p.crop))
      Object.assign(p, {
        stage: Stage.Empty,
        crop: Crop.Corn,
        progress: 0,
        patient: false,
        wild: false,
        compost: false,
        frozen: false,
        waits: false,
      });
  s.events = s.events.filter(({ type, a, target }) => {
    if (type === Ev.Kill) return a in ENEMIES;
    if (type === Ev.Hit || type === Ev.Dull) return target in ENEMIES;
    if (type === Ev.Built) return isBuilding(a);
    if (type === Ev.Relic) return isBiome(a);
    return EVENTS.has(type) && (!CROP_EVENTS.has(type) || isCrop(a));
  });
  return s;
}

/** Where the journey is until the server says it. */
export const SETS_OUT: Pick<RunState, 'stretch' | 'lands' | 'village' | 'iced' | 'seeds'> = {
  stretch: 0,
  lands: [],
  village: RUINS,
  iced: [],
  seeds: USUAL_SEEDS,
};

/** The same with the run. */
export function onlyKnownRun({ players, ...run }: RunState): RunState {
  return {
    ...run,
    dimmed: run.dimmed.filter((i) => i in LANTERNS),
    biome: isBiome(run.biome) ? run.biome : Biome.Forest,
    lands: run.lands.map((biome) => (isBiome(biome) ? biome : Biome.Forest)),
    roads: run.roads.filter(isBiome),
    seeds: isSeeds(run.seeds) ? run.seeds : USUAL_SEEDS,
    ahead: run.ahead !== null && isBiome(run.ahead) ? run.ahead : null,
    boons: run.boons.filter(isBoon),
    choice: run.choice.filter(isBoon),
    village: isVillage(run.village) ? run.village : RUINS,
    players: players.map((p) => ({
      ...p,
      guest: isGuest(p.guest) ? p.guest : Guest.Usual,
      hat: isFeat(p.hat) ? p.hat : null,
      upgrades: p.upgrades.filter(isUpgrade),
      road: isBiome(p.road) ? p.road : null,
    })),
  };
}
