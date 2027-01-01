import { expect, it } from 'vitest';
import {
  Biome,
  Boon,
  Crop,
  Deed,
  EnemyKind,
  Ev,
  Feat,
  Guest,
  Stage,
  USUAL_SEEDS,
  World,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  type BiomeId,
  type BoonId,
  type CropKind,
  type Seeds,
} from '@ce/shared';
import { onlyKnown, onlyKnownRun } from '../src/known.ts';

it('de lo que hace un jugador y de a quién da un golpe tampoco llega lo que no conoce', () => {
  const w = new World(1);
  w.addPlayer(0);
  const known = (deed: number, deedCrop: number, target: number, type: number = Ev.Hit): unknown[] => {
    const s = decodeSnapshot(encodeSnapshot(w));
    Object.assign(s.players[0], { deed, deedCrop });
    s.events = [{ type, x: 0, y: 0, a: 1, target }];
    const { players, events } = onlyKnown(s);
    return [players[0].deed, players[0].deedCrop, events.length];
  };
  expect(known(Deed.Use, Crop.Chili, EnemyKind.Wasp)).toEqual([Deed.Use, Crop.Chili, 1]);
  expect(known(Deed.Use, 9, 251)).toEqual([Deed.None, Crop.Corn, 0]);
  expect(known(15, Crop.Chili, 250)).toEqual([Deed.None, Crop.Corn, 0]);
  expect(known(Deed.Use, Crop.Chili, 250, Ev.Dull)).toEqual([Deed.Use, Crop.Chili, 0]);
  expect(known(Deed.Use, Crop.Chili, EnemyKind.Onion, Ev.Dull)).toEqual([Deed.Use, Crop.Chili, 1]);
});

it('de un cultivo que no conoce no llega ni la planta ni lo que se hace con él', () => {
  const w = new World(1);
  w.plots[0] = { stage: Stage.Ripe, crop: Crop.Chili, t: 5, patience: 1.5, compost: false, wild: false, frozen: false };
  const s = decodeSnapshot(encodeSnapshot(w));
  expect(s.plots[0]).toMatchObject({ stage: Stage.Ripe, patient: true });
  expect(s.plots[0].progress).toBeGreaterThan(0);
  Object.assign(s.plots[0], { crop: 9 as CropKind, waits: true, wild: true });
  const about = [
    Ev.Plant,
    Ev.Water,
    Ev.Harvest,
    Ev.Awaken,
    Ev.Eaten,
    Ev.Pickup,
    Ev.Feed,
    Ev.Bounty,
    Ev.Feast,
    Ev.Spill,
    Ev.Spice,
  ];
  s.events = [9, Crop.Chili].flatMap((a) => about.map((type) => ({ type, x: 0, y: 0, a, target: 0 })));
  const { plots, events } = onlyKnown(s);
  expect(plots[0]).toEqual({
    stage: Stage.Empty,
    crop: Crop.Corn,
    progress: 0,
    patient: false,
    compost: false,
    wild: false,
    frozen: false,
    waits: false,
  });
  expect(events.map(({ type, a }) => [type, a])).toEqual(about.map((type) => [type, Crop.Chili]));
});

it('de una mejora del caparazón que no conoce no llega ni que se ofrece ni que se tiene', () => {
  const unknown = 251 as BoonId;
  const run = { ...runState(new World(1), 0), boons: [unknown, Boon.Well], choice: [Boon.DeepBarn, unknown] };
  expect(onlyKnownRun(run)).toMatchObject({ boons: [Boon.Well], choice: [Boon.DeepBarn] });
});

it('una tierra del viaje que no conoce es bosque, y las demás siguen en su sitio', () => {
  const run = { ...runState(new World(1), 0), lands: [Biome.Volcano, 99 as BiomeId, Biome.Ice] };
  expect(onlyKnownRun(run).lands).toEqual([Biome.Volcano, Biome.Forest, Biome.Ice]);
});

it('de un sitio adonde ir que no conoce no llega ni que se ofrece ni que alguien lo pide', () => {
  const w = new World(1),
    unknown = 99 as BiomeId;
  for (const id of [0, 1]) w.addPlayer(id);
  const run = { ...runState(w, 0), roads: [unknown, Biome.Ice], ahead: unknown };
  run.players = run.players.map((p) => ({ ...p, road: p.id === 0 ? unknown : Biome.Ice }));
  const { roads, ahead, players } = onlyKnownRun(run);
  expect([roads, ahead, players.map(({ road }) => road)]).toEqual([[Biome.Ice], null, [null, Biome.Ice]]);
});

it('de unos cultivos entre los que hay alguno que no conoce, llegan los de siempre', () => {
  const run = runState(new World(1), 0),
    other: Seeds = [Crop.Pumpkin, Crop.Chili, Crop.Corn];
  expect(onlyKnownRun({ ...run, seeds: other }).seeds).toEqual(other);
  expect(onlyKnownRun({ ...run, seeds: [Crop.Corn, 9 as CropKind, Crop.Chili] }).seeds).toEqual(USUAL_SEEDS);
});

it('quien va con alguien que no conoce va como siempre, y con un sombrero que no conoce, sin él', () => {
  const w = new World(1);
  for (const id of [0, 1]) w.addPlayer(id);
  const run = runState(w, 0);
  Object.assign(run.players[0], { guest: 99 });
  Object.assign(run.players[1], { guest: Guest.Singer, hat: Feat.Late });
  Object.assign(run.players[0], { hat: 99 });
  expect(onlyKnownRun(run).players.map(({ hat }) => hat)).toEqual([null, Feat.Late]);
  expect(onlyKnownRun(run).players.map(({ guest }) => guest)).toEqual([Guest.Usual, Guest.Singer]);
});
