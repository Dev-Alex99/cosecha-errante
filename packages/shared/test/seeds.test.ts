import { describe, expect, it } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  Difficulty,
  EnemyKind,
  GameHost,
  Leg,
  OFFERED,
  PLOTS,
  Phase,
  RecordedWorld,
  Replay,
  SAP,
  Stage,
  UPGRADES,
  USUAL_SEEDS,
  Upgrade,
  World,
  inOrder,
  isSeeds,
  journeyOf,
  readSaved,
  resume,
  runState,
  savedOf,
  seedBits,
  seedsOf,
  type CropKind,
  type PlayerInput,
  type Seeds,
} from '../src/index.ts';
import { HUNGER } from '../src/content/minds/white-hunger.ts';
import { sprout } from '../src/systems/plots.ts';
import { offerUpgrade } from '../src/systems/sap.ts';
import { fallNight } from '../src/scenario-parts.ts';
import { withFourth } from './fourth.ts';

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
function started(seeds: Seeds, seed = 5): World {
  const w = new World(seed);
  w.addPlayer(0);
  w.setSeeds(seeds);
  w.start();
  return w;
}
/** All the seeds but that one, and the fourth crop instead. */
const without = (crop: CropKind, fourth: CropKind): Seeds =>
  inOrder([...USUAL_SEEDS.filter((one) => one !== crop), fourth]);

describe('which crops a journey takes', () => {
  it('takes the usual three if nobody chooses', () => {
    const w = new World();
    expect(w.seeds).toEqual([Crop.Corn, Crop.Chili, Crop.Pumpkin]);
    expect(w.stock).toEqual(CROPS.map(({ start }) => start));
  });

  it('is three different ones that exist, and nothing else', () => {
    withFourth((fourth) => {
      expect(isSeeds([0, 1, fourth])).toBe(true);
      for (const raw of [
        [0, 1],
        [0, 1, 1],
        [0, 1, 2, fourth],
        [0, 1, 9],
        [0, 1, 1.5],
        [0, 1, '2'],
        [0, 1, -1],
        7,
        null,
        '012',
      ])
        expect({ raw, is: isSeeds(raw) }).toEqual({ raw, is: false });
    });
    expect(isSeeds([0, 1, 3])).toBe(false);
  });

  it('leaves each of the usual ones at its key, whatever order they are said in', () => {
    withFourth((fourth) => {
      expect(inOrder([fourth, 2, 0])).toEqual([0, fourth, 2]);
      expect(inOrder([2, 1, fourth])).toEqual([fourth, 1, 2]);
      expect(inOrder([2, 1, 0])).toEqual([0, 1, 2]);
    });
  });

  it('fits in a byte', () => {
    withFourth((fourth) => {
      for (const crop of USUAL_SEEDS)
        expect(inOrder(seedsOf(seedBits(without(crop, fourth))))).toEqual(without(crop, fourth));
    });
    for (const crop of Object.values(Crop)) expect(crop).toBeLessThan(8);
  });

  it('starts with some of each one it takes, and none of the one at home', () => {
    withFourth((fourth) => {
      const w = started([Crop.Corn, Crop.Pumpkin, fourth]);
      expect(w.stock).toEqual([CROPS[Crop.Corn].start, 0, CROPS[Crop.Pumpkin].start, 2]);
    });
  });

  it('cannot change once the journey is under way', () => {
    withFourth((fourth) => {
      const w = started(USUAL_SEEDS);
      w.stock[Crop.Corn] = 9;
      w.setSeeds(without(Crop.Chili, fourth));
      expect(w.seeds).toEqual(USUAL_SEEDS);
      expect(w.stock[Crop.Corn]).toBe(9);
    });
  });

  it('cannot change either in one that waits at the village', () => {
    const w = started(USUAL_SEEDS);
    w.leg = Leg.Village;
    const again = new World(w.seed);
    resume(again, journeyOf(w)!);
    expect(again.phase).toBe(Phase.Lobby);
    withFourth((fourth) => {
      again.setSeeds(without(Crop.Chili, fourth));
      expect(again.seeds).toEqual(USUAL_SEEDS);
    });
  });

  it('stays as it was if what is asked for makes no sense', () => {
    const w = new World();
    w.setSeeds([Crop.Corn, Crop.Chili]);
    expect(w.seeds).toEqual(USUAL_SEEDS);
  });

  it('can be chosen for the next one when it ends, and what was left does not change', () => {
    withFourth((fourth) => {
      const w = started(USUAL_SEEDS);
      const stock = [...w.stock];
      w.phase = Phase.Lost;
      w.setSeeds(without(Crop.Chili, fourth));
      expect(w.seeds).toEqual([0, fourth, 2]);
      expect(w.stock).toEqual(stock);
    });
  });
});

describe('the crop that stays at home', () => {
  it('is not planted by whoever asks for it', () => {
    withFourth((fourth) => {
      const w = started(without(Crop.Corn, fourth));
      const me = w.players.get(0)!;
      Object.assign(me.mover, { x: PLOTS[0].x, y: PLOTS[0].y });
      w.applyInput(0, input({ crop: Crop.Corn, buttons: Btn.Interact }));
      expect(me.crop).toBe(fourth);
      expect(w.plots[0]).toMatchObject({ stage: Stage.Dry, crop: fourth });
    });
  });

  it('does not come out of the parasites, nor of the forest that comes back, nor of the White Hunger', () => {
    withFourth((fourth) => {
      for (const crop of USUAL_SEEDS) {
        const w = started(without(crop, fourth));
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
  });

  it('has no upgrade that speaks of it', () => {
    const about = {
      [Crop.Corn]: Upgrade.HardGrain,
      [Crop.Chili]: Upgrade.LongEmber,
      [Crop.Pumpkin]: Upgrade.HeavyPulp,
    };
    withFourth((fourth) => {
      for (const crop of USUAL_SEEDS) {
        expect(UPGRADES[about[crop as keyof typeof about]].crop).toBe(crop);
        const w = started(without(crop, fourth)),
          p = w.players.get(0)!;
        w.sap = SAP.opens.at(-1)!;
        const seen = new Set<number>();
        for (let i = 0; i < 60; i++) {
          p.offer = [];
          offerUpgrade(w, p);
          for (const id of p.offer) seen.add(id);
        }
        expect(seen).toEqual(new Set(OFFERED.filter((id) => id !== about[crop as keyof typeof about])));
      }
    });
  });
});

describe('who says it, and who knows', () => {
  it('is said by the leader, and everybody sees it', () => {
    withFourth((fourth) => {
      const host = new GameHost(1, () => 3);
      const [ana, bea] = [host.join()!, host.join()!];
      host.command(bea, { t: 'seeds', seeds: without(Crop.Chili, fourth) });
      expect(host.world.seeds).toEqual(USUAL_SEEDS);
      host.command(ana, { t: 'seeds', seeds: without(Crop.Chili, fourth) });
      expect(runState(host.world, ana).seeds).toEqual([0, fourth, 2]);
    });
  });

  it('is kept for the next journey', () => {
    withFourth((fourth) => {
      const host = new GameHost(1, () => 3),
        ana = host.join()!;
      host.command(ana, { t: 'seeds', seeds: without(Crop.Pumpkin, fourth) });
      host.command(ana, { t: 'difficulty', difficulty: Difficulty.Hard });
      host.command(ana, { t: 'start' });
      host.world.phase = Phase.Lost;
      host.command(ana, { t: 'restart' });
      expect(host.world.seeds).toEqual([0, 1, fourth]);
      expect(host.world.stock).toEqual([6, 3, 0, 2]);
    });
  });

  it('is in the recording of the game', () => {
    withFourth((fourth) => {
      const w = new RecordedWorld(8, 0, 2);
      w.addPlayer(0);
      w.setSeeds([fourth, 2, 0]);
      w.start();
      w.step();
      const replay = new Replay(w.recording);
      while (replay.next());
      expect(replay.world.seeds).toEqual([0, fourth, 2]);
      expect(replay.world.stock).toEqual(w.stock);
    });
  });

  it('waits at the village with the journey, and one saved before took the usual ones', () => {
    withFourth((fourth) => {
      const w = started(without(Crop.Chili, fourth));
      w.leg = Leg.Village;
      expect(journeyOf(w)).not.toBeNull();
      const file = JSON.parse(JSON.stringify(savedOf(w)));
      expect(readSaved(file)!.journey!.seeds).toEqual([0, fourth, 2]);
      const again = new GameHost(1, () => 3, readSaved(file));
      expect(again.world.seeds).toEqual([0, fourth, 2]);
      again.join();
      again.command(0, { t: 'seeds', seeds: USUAL_SEEDS });
      expect(again.world.seeds, 'it is under way').toEqual([0, fourth, 2]);

      Reflect.deleteProperty(file.journey, 'seeds');
      expect(readSaved(file)!.journey!.seeds).toEqual(USUAL_SEEDS);
      file.journey.seeds = [0, 1, 7];
      expect(readSaved(file), 'it is of a later version: nobody writes over it').toBeNull();
    });
  });
});
