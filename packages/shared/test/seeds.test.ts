import { describe, expect, it, vi } from 'vitest';
import {
  BUILDINGS,
  Biome,
  Btn,
  CROPS,
  Crop,
  Difficulty,
  EnemyKind,
  GameHost,
  Leg,
  PLOTS,
  Phase,
  RecordedWorld,
  Replay,
  SAP,
  Stage,
  UPGRADES,
  USUAL_SEEDS,
  Building,
  OFFERED,
  RUINS,
  Upgrade,
  World,
  handOver,
  inOrder,
  isSeeds,
  journeyOf,
  openedBy,
  readSaved,
  resume,
  runState,
  savedOf,
  seedBits,
  seedsOf,
  withRelic,
  type CropKind,
  type PlayerInput,
  type Seeds,
  type Village,
  type UpgradeId,
} from '../src/index.ts';
import { HUNGER } from '../src/content/minds/white-hunger.ts';
import { sprout } from '../src/systems/plots.ts';
import { offerUpgrade } from '../src/systems/sap.ts';
import { fallNight } from '../src/scenario-parts.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 0,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});
/** Those that need nothing of the village. */
const USUAL = OFFERED.filter((id) => UPGRADES[id].crafted === undefined);
const FORGED: Village = { ...RUINS, works: { [Building.Workshop]: { level: 1, given: [], relic: false } } };
function started(seeds: Seeds, seed = 5): World {
  const w = new World(seed);
  w.addPlayer(0);
  w.setSeeds(seeds);
  w.start();
  return w;
}
const isUsual = (crop: CropKind): boolean => USUAL_SEEDS.includes(crop);
/** All the seeds but that one, and the onion instead. */
const without = (crop: CropKind): Seeds => inOrder([...USUAL_SEEDS.filter((one) => one !== crop), Crop.Onion]);

describe('which crops a journey takes', () => {
  it('takes the usual three if nobody chooses', () => {
    const w = new World();
    expect(w.seeds).toEqual([Crop.Corn, Crop.Chili, Crop.Pumpkin]);
    expect(w.stock).toEqual(CROPS.map(({ start }, crop) => (isUsual(crop as CropKind) ? start : 0)));
  });

  it('is three different ones that exist, and nothing else', () => {
    expect(isSeeds([0, 1, Crop.Onion])).toBe(true);
    for (const raw of [
      [0, 1],
      [0, 1, 1],
      USUAL_SEEDS.concat(Crop.Onion),
      [0, 1, 9],
      [0, 1, 1.5],
      [0, 1, '2'],
      [0, 1, -1],
      7,
      null,
      '012',
    ])
      expect({ raw, is: isSeeds(raw) }).toEqual({ raw, is: false });
    expect(isSeeds([0, 1, CROPS.length])).toBe(false);
  });

  it('leaves each of the usual ones at its key, whatever order they are said in', () => {
    expect(inOrder([Crop.Onion, 2, 0])).toEqual([0, Crop.Onion, 2]);
    expect(inOrder([2, 1, Crop.Onion])).toEqual([Crop.Onion, 1, 2]);
    expect(inOrder([2, 1, 0])).toEqual([0, 1, 2]);
  });

  it('fits in a byte', () => {
    for (const crop of USUAL_SEEDS) expect(inOrder(seedsOf(seedBits(without(crop))))).toEqual(without(crop));
    for (const crop of Object.values(Crop)) expect(crop).toBeLessThan(8);
  });

  it('starts with some of each one it takes, and none of the one at home', () => {
    const w = started([Crop.Corn, Crop.Pumpkin, Crop.Onion]);
    expect(w.stock).toEqual([CROPS[Crop.Corn].start, 0, CROPS[Crop.Pumpkin].start, 2, 0]);
  });

  it('cannot change once the journey is under way', () => {
    const w = started(USUAL_SEEDS);
    w.stock[Crop.Corn] = 9;
    w.setSeeds(without(Crop.Chili));
    expect(w.seeds).toEqual(USUAL_SEEDS);
    expect(w.stock[Crop.Corn]).toBe(9);
  });

  it('cannot change either in one that waits at the village', () => {
    const w = started(USUAL_SEEDS);
    w.leg = Leg.Village;
    const again = new World(w.seed);
    resume(again, journeyOf(w)!);
    expect(again.phase).toBe(Phase.Lobby);
    again.setSeeds(without(Crop.Chili));
    expect(again.seeds).toEqual(USUAL_SEEDS);
  });

  it('stays as it was if what is asked for makes no sense', () => {
    const w = new World();
    w.setSeeds([Crop.Corn, Crop.Chili]);
    expect(w.seeds).toEqual(USUAL_SEEDS);
  });

  it('can be chosen for the next one when it ends, and what was left does not change', () => {
    const w = started(USUAL_SEEDS);
    const stock = [...w.stock];
    w.phase = Phase.Lost;
    w.setSeeds(without(Crop.Chili));
    expect(w.seeds).toEqual([0, Crop.Onion, 2]);
    expect(w.stock).toEqual(stock);
  });
});

describe('the crop that stays at home', () => {
  it('is not planted by whoever asks for it', () => {
    const w = started(without(Crop.Corn));
    const me = w.players.get(0)!;
    Object.assign(me.mover, { x: PLOTS[0].x, y: PLOTS[0].y });
    w.applyInput(0, input({ crop: Crop.Corn, buttons: Btn.Interact }));
    expect(me.crop).toBe(Crop.Onion);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Dry, crop: Crop.Onion });
  });

  it('does not come out of the parasites, nor of the forest that comes back, nor of the White Hunger', () => {
    for (const crop of USUAL_SEEDS) {
      const w = started(without(crop));
      w.beastHp = 1e6;
      w.pickups = [];
      for (let i = 0; i < 80; i++) w.killEnemy(w.spawnEnemy(EnemyKind.Tick, 100, 100, true)!);
      const left = w.pickups.reduce((sum, { lives }) => sum + lives.length, 0);
      expect(left, 'some leave something').toBeGreaterThan(0);
      expect(left, 'and some do not').toBeLessThan(60);
      for (let i = 0; i < 20; i++) {
        for (const plot of w.plots) plot.stage = Stage.Empty;
        sprout(w);
        for (const plot of w.plots) expect(w.seeds).toContain(plot.crop);
      }
      w.pickups = [];
      fallNight(w, 3, 10);
      const hunger = w.spawnEnemy(EnemyKind.WhiteHunger, 120, 0)!;
      hunger.hp = hunger.maxHp * (HUNGER.steps[0] - 0.01);
      w.step();
      expect(w.pickups.length, 'she drops what she had eaten').toBeGreaterThan(3);
      for (const pickup of w.pickups) expect(w.seeds).toContain(pickup.crop);
    }
  });

  it('has no upgrade that speaks of it', () => {
    // The turnip has none yet.
    const about: Readonly<Record<Exclude<CropKind, typeof Crop.Turnip>, UpgradeId>> = {
      [Crop.Corn]: Upgrade.HardGrain,
      [Crop.Chili]: Upgrade.LongEmber,
      [Crop.Pumpkin]: Upgrade.HeavyPulp,
      [Crop.Onion]: Upgrade.LongCry,
    };
    for (const crop of [...USUAL_SEEDS, Crop.Onion]) {
      expect(UPGRADES[about[crop as keyof typeof about]].crop).toBe(crop);
      const w = started(crop === Crop.Onion ? USUAL_SEEDS : without(crop)),
        p = w.players.get(0)!;
      w.sap = SAP.opens.at(-1)!;
      const seen = new Set<number>();
      for (let i = 0; i < 60; i++) {
        p.offer = [];
        offerUpgrade(w, p);
        for (const id of p.offer) seen.add(id);
      }
      expect(seen).toEqual(new Set(USUAL.filter((id) => id !== about[crop as keyof typeof about])));
      // Nor those of the workshop, once it stands.
      w.setVillage(FORGED);
      for (let i = 0; i < 60; i++) {
        p.offer = [];
        offerUpgrade(w, p);
        for (const id of p.offer) expect(UPGRADES[id].crop).not.toBe(crop);
      }
    }
  });
});

describe('who says it, and who knows', () => {
  it('is said by the leader', () => {
    const host = new GameHost(1, () => 3);
    const [ana, bea] = [host.join()!, host.join()!];
    const said = vi.spyOn(host.world, 'setSeeds');
    host.command(bea, { t: 'seeds', seeds: USUAL_SEEDS });
    expect(said).not.toHaveBeenCalled();
    host.command(ana, { t: 'seeds', seeds: USUAL_SEEDS });
    expect(said).toHaveBeenCalledWith(USUAL_SEEDS);
  });

  it('is seen by everybody, and kept for the next journey', () => {
    const host = new GameHost(1, () => 3),
      ana = host.join()!;
    host.world.setSeeds(without(Crop.Pumpkin));
    host.command(ana, { t: 'difficulty', difficulty: Difficulty.Hard });
    host.command(ana, { t: 'start' });
    expect(runState(host.world, ana).seeds).toEqual([0, 1, Crop.Onion]);
    host.world.phase = Phase.Lost;
    host.command(ana, { t: 'restart' });
    expect(host.world.seeds).toEqual([0, 1, Crop.Onion]);
    expect(host.world.stock).toEqual([6, 3, 0, 2, 0]);
  });

  it('can be the onion for whoever has the seedhouse, also in the journeys that come after', () => {
    const { needs } = BUILDINGS[Building.Seedhouse].levels[0];
    let village = handOver(withRelic(RUINS, Biome.Forest), Building.Seedhouse, null);
    const host = new GameHost(1, () => 3),
      ana = host.join()!;
    const asks = (): Seeds => {
      host.world.setVillage(village);
      host.command(ana, { t: 'seeds', seeds: without(Crop.Chili) });
      return host.world.seeds;
    };
    for (const crop of USUAL_SEEDS)
      for (let i = 0; i < needs[crop]!; i++) {
        expect(asks(), 'something is still missing').toEqual(USUAL_SEEDS);
        village = handOver(village, Building.Seedhouse, crop);
      }
    expect(openedBy(village)).toEqual([Crop.Onion]);
    expect(asks()).toEqual([0, Crop.Onion, 2]);
    host.command(ana, { t: 'start' });
    host.world.phase = Phase.Lost;
    host.command(ana, { t: 'restart' });
    expect(host.world.seeds).toEqual([0, Crop.Onion, 2]);

    // It is kept with the village, and so is the journey that carries it.
    host.world.leg = Leg.Village;
    const saved = readSaved(JSON.parse(JSON.stringify(savedOf(host.world))))!;
    expect(saved.journey!.seeds).toEqual([0, Crop.Onion, 2]);
    expect(saved.journey!.stock[Crop.Onion]).toBe(CROPS[Crop.Onion].start);
  });

  it('cannot be the onion for the rest, however the order or the file are written', () => {
    const host = new GameHost(1, () => 3),
      ana = host.join()!;
    host.command(ana, { t: 'seeds', seeds: without(Crop.Chili) });
    expect(host.world.seeds).toEqual(USUAL_SEEDS);
    host.command(ana, { t: 'start' });
    expect(host.world.stock[Crop.Onion]).toBe(0);

    const w = started(without(Crop.Chili));
    w.leg = Leg.Village;
    Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Onion });
    Object.assign(w.plots[1], { stage: Stage.Ripe, crop: Crop.Pumpkin });
    Object.assign(w.plots[2], { stage: Stage.Empty, crop: Crop.Onion, compost: true });
    const mine = { upgrades: [Upgrade.LongCry, Upgrade.LongEmber], offer: [Upgrade.HardGrain, Upgrade.LongCry] };
    Object.assign(w.players.get(0)!, mine);
    const { journey } = readSaved(JSON.parse(JSON.stringify(savedOf(w))))!;
    expect([journey!.seeds, journey!.stock]).toEqual([USUAL_SEEDS, [6, 0, 1, 0, 0]]);
    // Nor what only served for it.
    expect(journey!.players[0]).toMatchObject({ upgrades: [Upgrade.LongEmber], offer: [Upgrade.HardGrain] });
    expect(journey!.plots.slice(0, 3)).toMatchObject([
      { stage: Stage.Empty },
      { stage: Stage.Ripe, crop: Crop.Pumpkin },
      { stage: Stage.Empty, compost: true },
    ]);
  });

  it('is in the recording of the game', () => {
    const w = new RecordedWorld(8, 0, 2);
    w.addPlayer(0);
    w.setSeeds([Crop.Onion, 2, 0]);
    w.start();
    w.step();
    const replay = new Replay(w.recording);
    while (replay.next());
    expect(replay.world.seeds).toEqual([0, Crop.Onion, 2]);
    expect(replay.world.stock).toEqual(w.stock);
  });

  it('waits at the village with the journey, and one saved before took the usual ones', () => {
    const w = started(without(Crop.Chili));
    w.leg = Leg.Village;
    const waiting = journeyOf(w)!;
    expect(waiting.seeds).toEqual([0, Crop.Onion, 2]);
    const again = new GameHost(1, () => 3, { ...savedOf(w), journey: waiting });
    expect(again.world.seeds).toEqual([0, Crop.Onion, 2]);
    again.join();
    again.command(0, { t: 'seeds', seeds: USUAL_SEEDS });
    expect(again.world.seeds, 'it is under way').toEqual([0, Crop.Onion, 2]);

    const file = JSON.parse(JSON.stringify(savedOf(started(USUAL_SEEDS))));
    file.journey = JSON.parse(JSON.stringify(waiting));
    Reflect.deleteProperty(file.journey, 'seeds');
    expect(readSaved(file)!.journey!.seeds).toEqual(USUAL_SEEDS);
    file.journey.seeds = [0, 1, 7];
    expect(readSaved(file), 'it is of a later version: nobody writes over it').toBeNull();
  });
});
