import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BIOMES,
  Biome,
  Btn,
  CROPS,
  Crop,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  RESTLESS_MULT,
  Stage,
  TICK_RATE,
  Upgrade,
  World,
  computeStats,
  decodeSnapshot,
  encodeSnapshot,
  type BiomeId,
  type CropKind,
  type UpgradeId,
} from '../src/index.ts';

const { GoodHand, Patience, BigRation } = Upgrade;
const { Corn, Chili, Pumpkin } = Crop;
/** Two farmers on a quiet farm. Only the first one has what is said. */
function farm(...upgrades: UpgradeId[]): World {
  const w = new World(3);
  for (const id of [0, 1]) w.addPlayer(id);
  w.players.get(0)!.upgrades = upgrades;
  w.start();
  w.enemies = [];
  w.stock.fill(0);
  w.food = 40;
  return w;
}
/** That player presses the key there, and what happened. */
function act(w: World, id: number, at: { x: number; y: number }, crop: CropKind = Corn): number[] {
  const p = w.players.get(id)!;
  Object.assign(p.mover, { x: at.x, y: at.y });
  p.interactCd = 0;
  w.events = [];
  w.applyInput(id, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
  return w.events.map(({ type }) => type);
}
const plot = (w: World, stage: number, crop: CropKind = Corn, i = 0): void =>
  void Object.assign(w.plots[i], { stage, crop, t: 0, patience: 1, compost: false, wild: false, frozen: false });
const patient = (w: World, i = 0): boolean => decodeSnapshot(encodeSnapshot(w)).plots[i].patient;

describe('a good hand', () => {
  it.each([Corn, Chili, Pumpkin])(
    'gives three times as much of a restless plant, only to whoever has it (%i)',
    (crop) => {
      const got = [0, 1].map((id) => {
        const w = farm(GoodHand);
        plot(w, Stage.Restless, crop);
        return [act(w, id, PLOTS[0]), w.stock[crop]];
      });
      const units = CROPS[crop].yield;
      expect(got).toEqual([
        [[Ev.Harvest, Ev.Bounty], units * 3],
        [[Ev.Harvest], units * RESTLESS_MULT],
      ]);
    },
  );

  it('changes nothing of a plant that is only ripe', () => {
    const w = farm(GoodHand);
    plot(w, Stage.Ripe);
    expect([act(w, 0, PLOTS[0]), w.stock[Corn]]).toEqual([[Ev.Harvest], CROPS[Corn].yield]);
  });
});

describe('patience', () => {
  /** Ticks that the plant which that player waters is ripe, and then restless. */
  function lasts(id: number, crop: CropKind, biome: BiomeId = Biome.Forest): number[] {
    const w = farm(Patience);
    w.biome = biome;
    plot(w, Stage.Dry, crop);
    act(w, id, PLOTS[0]);
    const ticks = { [Stage.Growing]: 0, [Stage.Ripe]: 0, [Stage.Restless]: 0 } as Record<number, number>;
    while (w.plots[0].stage !== Stage.Empty) {
      ticks[w.plots[0].stage]++;
      w.food = 40;
      w.enemies = [];
      w.step();
    }
    return [ticks[Stage.Growing], ticks[Stage.Ripe], ticks[Stage.Restless]];
  }

  it.each([Corn, Chili, Pumpkin])('keeps restless for 9 s, and not 6, only what its owner waters (%i)', (crop) => {
    const { grow, ripe, restless } = CROPS[crop];
    expect(lasts(1, crop)).toEqual([grow, ripe, restless]);
    const [growing, waiting, held] = lasts(0, crop);
    expect([growing, waiting]).toEqual([grow, ripe]);
    // A third of a turn may be left over from adding thirds.
    expect(Math.abs(held - 9 * TICK_RATE)).toBeLessThanOrEqual(1);
  });

  // A biome changes how long a plant grows and is ripe, and patience, how long it warns: neither touches the other.
  it.each(Object.values(Biome))(
    'holds for the same 9 s in each biome, and changes nothing else there (%i)',
    (biome) => {
      const [mine, theirs] = [0, 1].map((id) => lasts(id, Corn, biome));
      expect(mine.slice(0, 2)).toEqual(theirs.slice(0, 2));
      expect(theirs[2]).toBe(CROPS[Corn].restless);
      expect(Math.abs(mine[2] - 9 * TICK_RATE)).toBeLessThanOrEqual(1);
      const { grow, ripe } = BIOMES[biome];
      expect(Math.abs(mine[0] - CROPS[Corn].grow * grow)).toBeLessThanOrEqual(2);
      expect(Math.abs(mine[1] - CROPS[Corn].ripe * ripe)).toBeLessThanOrEqual(2);
    },
  );

  it('is only for what is watered: nothing of it stays in the earth', () => {
    const w = farm(Patience);
    plot(w, Stage.Ripe);
    act(w, 0, PLOTS[0]);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Empty, patience: 1, compost: false, wild: false, frozen: false });
    w.stock[Corn] = 1;
    act(w, 0, PLOTS[0]);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Dry, patience: 1, compost: false, wild: false, frozen: false });
  });

  it('is seen on the plant from when it is watered, by everybody, and goes with it', () => {
    const w = farm(Patience);
    for (const i of [0, 1]) {
      plot(w, Stage.Dry, Corn, i);
      act(w, i, PLOTS[i]);
    }
    expect([patient(w, 0), patient(w, 1)]).toEqual([true, false]);
    // Whoever harvests it does not need to have it.
    w.plots[0].stage = Stage.Ripe;
    act(w, 1, PLOTS[0]);
    expect(patient(w)).toBe(false);
  });

  it('does not stay in the plot when the plant wakes up or is eaten, nor in the next one', () => {
    const w = farm(Patience);
    plot(w, Stage.Dry);
    act(w, 0, PLOTS[0]);
    Object.assign(w.plots[0], { stage: Stage.Restless, t: CROPS[Corn].restless - 0.1 });
    w.step();
    expect(w.enemies.map(({ kind }) => kind)).toEqual([EnemyKind.Corn]);
    expect([w.plots[0].stage, patient(w)]).toEqual([Stage.Empty, false]);
    act(w, 0, PLOTS[0]);
    expect([w.plots[0].stage, patient(w)]).toEqual([Stage.Dry, false]);
    act(w, 1, PLOTS[0]);
    expect([w.plots[0].stage, patient(w)]).toEqual([Stage.Growing, false]);
  });
});

describe('a generous ration', () => {
  it.each([Corn, Chili, Pumpkin])('feeds 30% more, only from the hands of whoever has it (%i)', (crop) => {
    const fed = [0, 1].map((id) => {
      const w = farm(BigRation);
      w.stock[crop] = 1;
      const events = act(w, id, MOUTH, crop);
      return [events, w.food - 40, w.stock[crop]];
    });
    const { food } = CROPS[crop];
    expect(fed).toEqual([
      [[Ev.Feed, Ev.Feast], expect.closeTo(food * 1.3, 5), 0],
      [[Ev.Feed], food, 0],
    ]);
  });

  it('does not fill the beast more than it can be', () => {
    const w = farm(BigRation);
    w.stock[Pumpkin] = 1;
    w.food = BEAST.foodMax - 3;
    act(w, 0, MOUTH, Pumpkin);
    expect(w.food).toBe(BEAST.foodMax);
  });
});

it('none of the three changes what another one does', () => {
  const plain = computeStats([]);
  for (const [id, own] of [
    [GoodHand, 'restlessYield'],
    [Patience, 'patience'],
    [BigRation, 'ration'],
  ] as const) {
    const stats = computeStats([id]);
    expect(stats[own]).toBeGreaterThan(plain[own]);
    expect({ ...stats, [own]: plain[own] }).toEqual(plain);
  }
});
