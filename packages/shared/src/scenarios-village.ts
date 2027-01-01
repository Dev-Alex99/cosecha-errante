import { DAY_TICKS, HILL, STOP, WAY, sec } from './config.ts';
import { BUILDINGS, Biome, Building, Feat, Guest, type BuildingId } from './content/index.ts';
import { Leg } from './entities.ts';
import { fillStore, place, plantFor, ripenAll, type Scenario } from './scenario-parts.ts';
import { layDown, spoilsOf } from './systems/pickups.ts';
import { RUINS, withRelic, type Village } from './village.ts';
import type { World } from './world.ts';

/** The beast has just lain down beside it, with a full store and the relic of the first boss. */
function atTheVillage(w: World, before = RUINS): void {
  w.setVillage(before);
  w.start();
  Object.assign(w, { leg: Leg.Village, day: 3, clock: STOP.arrives, enemies: [], food: 70 });
  w.village = withRelic(w.village, Biome.Forest);
  plantFor(w);
  fillStore(w);
}
const { x, y } = BUILDINGS[Building.Granary].at;

/** The granary has two levels, and of the third one only the relic is missing. */
const NEARLY: Village = {
  ...RUINS,
  works: { [Building.Granary]: { level: 2, given: [9, 5, 3], relic: false } },
};
const WITH_RELIC: Village = { ...RUINS, works: { [Building.Granary]: { level: 0, given: [], relic: true } } };
/** At its last level, however many it has. */
const finished = (id: BuildingId) => ({ level: BUILDINGS[id].levels.length, given: [], relic: false });
export const REBUILT: Village = {
  ...RUINS,
  works: {
    [Building.Granary]: finished(Building.Granary),
    [Building.Inn]: finished(Building.Inn),
    [Building.Seedhouse]: finished(Building.Seedhouse),
    [Building.Lookout]: finished(Building.Lookout),
    [Building.Workshop]: finished(Building.Workshop),
  },
};
/** Of the inn only a corn is missing. */
const NEARLY_INN: Village = { ...RUINS, works: { [Building.Inn]: { level: 0, given: [4, 3, 2], relic: true } } };
/** The same of its second level: with it, what they are remembered for can be worn. */
const NEARLY_HATS: Village = {
  ...RUINS,
  works: { [Building.Inn]: { level: 1, given: [7, 5, 3], relic: true } },
  feats: [Feat.Queen, Feat.Standing],
};
/** Of the lookout only the pumpkin and the relic are missing. */
const WATCHED: Village = { ...RUINS, works: { [Building.Lookout]: { level: 0, given: [4, 3, 0], relic: false } } };
const TOWER = BUILDINGS[Building.Lookout].at;
/** Of the workshop, only the relic and a corn are missing. */
const FORGED: Village = { ...RUINS, works: { [Building.Workshop]: { level: 0, given: [4, 3, 1], relic: false } } };
const FORGE = BUILDINGS[Building.Workshop].at;
/** And of the seedhouse. */
const SOWN: Village = { ...RUINS, works: { [Building.Seedhouse]: { level: 0, given: [4, 3, 0], relic: false } } };
const SEEDS = BUILDINGS[Building.Seedhouse].at;

export const VILLAGE_SCENARIOS = {
  /** In ruins, with a player at the door of the granary. */
  pueblo: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w);
      place(w, 0, x, y);
    },
  },

  /** In ruins too, with the player still on the shell: from there the village is not seen. */
  'pueblo-lejos': {
    seed: 7,
    players: 1,
    setUp: (w) => atTheVillage(w),
  },

  /** One step before leaving, with every plot ripe: the beast watches over them as soon as the player goes on. */
  vela: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w);
      ripenAll(w);
      place(w, 0, WAY.from.x - 16, WAY.from.y);
    },
  },

  /** The same with a full team: at the granary, on the way there, among the ruins and still on the shell. */
  'pueblo-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      atTheVillage(w);
      place(w, 0, x, y);
      place(w, 1, (WAY.from.x + WAY.to.x) / 2, (WAY.from.y + WAY.to.y) / 2);
      place(w, 2, HILL.x + 60, HILL.y + 60);
    },
  },

  /** With the relic, which is the first thing that is handed over, its last level is finished. */
  granero: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, NEARLY);
      place(w, 0, x, y);
    },
  },

  /** The relic is already there, and each thing that is handed over puts some pieces of the first level in place. */
  obra: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, WITH_RELIC);
      place(w, 0, x, y);
    },
  },

  /** All that can be rebuilt is finished, and everybody is back, in the evening, with a full team. */
  'pueblo-en-pie': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      atTheVillage(w, REBUILT);
      w.clock = Math.round(DAY_TICKS * 0.8);
      place(w, 0, x + 40, y + 24);
      place(w, 1, x - 30, y + 30);
      place(w, 2, HILL.x + 60, HILL.y + 60);
    },
  },

  /** At the lookout, with the relic, which is handed over first, and then the pumpkin: its first level is finished. */
  mirador: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, WATCHED);
      place(w, 0, TOWER.x, TOWER.y);
    },
  },

  /** The same at the seedhouse: with it, another crop can be chosen before the next journey. */
  semillero: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, SOWN);
      place(w, 0, SEEDS.x, SEEDS.y);
    },
  },

  /** At the workshop, with the relic, which is handed over first, and then the corn: its first level is finished. */
  taller: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, FORGED);
      place(w, 0, FORGE.x, FORGE.y);
    },
  },
  /** At the inn, with the last corn in the hand: its first level is finished, and the innkeeper comes. */
  posada: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w, NEARLY_INN);
      place(w, 0, BUILDINGS[Building.Inn].at.x, BUILDINGS[Building.Inn].at.y);
    },
  },

  /** At the inn with a full team, and the last corn of its second level: two hats bloom next to them, for all four. */
  sombreros: {
    seed: 7,
    players: 4,
    setUp: (w) => {
      const { at } = BUILDINGS[Building.Inn];
      w.setGuest(1, Guest.Singer);
      w.setGuest(2, Guest.Muleteer);
      atTheVillage(w, NEARLY_HATS);
      place(w, 0, at.x, at.y);
      place(w, 1, at.x - 34, at.y + 14);
      place(w, 2, at.x + 34, at.y + 20);
      place(w, 3, at.x - 6, at.y + 36);
    },
  },

  /** The lookout stands, and of a full team three have said where to go: they do not agree. */
  'rumbo-4': {
    seed: 7,
    players: 4,
    setUp: (w) => {
      atTheVillage(w, REBUILT);
      place(w, 0, TOWER.x, TOWER.y);
      place(w, 1, TOWER.x - 40, TOWER.y + 20);
      place(w, 2, HILL.x + 60, HILL.y + 60);
      w.pointTo(1, Biome.Volcano);
      w.pointTo(2, Biome.Ice);
      w.pointTo(3, Biome.Volcano);
    },
  },

  /** With a full store and what the Rescoldo left still on the shell: the beast goes on in twelve seconds. */
  botin: {
    seed: 7,
    players: 1,
    setUp: (w) => {
      atTheVillage(w);
      Object.assign(w, { clock: DAY_TICKS - sec(12), route: Biome.Volcano, biome: Biome.Volcano });
      for (const spoil of spoilsOf({ x: 80, y: -20, yields: 4 }, w.seeds)) layDown(w, spoil);
      place(w, 0, 30, 60);
    },
  },

  /** Five seconds before the beast goes on, with somebody who is still there. */
  partida: {
    seed: 7,
    players: 2,
    setUp: (w) => {
      atTheVillage(w);
      Object.assign(w, { clock: DAY_TICKS - sec(5), route: Biome.Volcano });
      place(w, 0, x, y);
    },
  },
} as const satisfies Record<string, Scenario>;
