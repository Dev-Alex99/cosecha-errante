import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  Building,
  RUINS,
  withRelic,
  BARN,
  BEAST,
  BOMB,
  Biome,
  Btn,
  CHILI_CONE,
  CORN_SHOT,
  CROPS,
  Crop,
  DAY_TICKS,
  Difficulty,
  EnemyKind,
  Leg,
  MOUTH,
  NIGHT_TICKS,
  PEBBLE,
  PICKUP,
  PLAYER,
  PLOTS,
  RESTLESS_MULT,
  STRETCHES,
  Stage,
  World,
  sec,
  spoilAt,
  type PlayerInput,
  USUAL_SEEDS,
  storeOf,
} from '../src/index.ts';
import { playRun, type RunResult } from './run.ts';
import type { StrategyName } from './strategies.ts';
import { measure } from './usage.ts';

/** A team by day, far from the heart, and what it uses. */
function game(players = 1) {
  const w = new World(3);
  for (let id = 0; id < players; id++) Object.assign(w.addPlayer(id).mover, { x: -200, y: 0 });
  w.start();
  w.stock = CROPS.map(() => 5);
  const usage = measure(w);
  let seq = 0;
  const play = (input: Partial<PlayerInput>, ticks = 1): void => {
    w.applyInput(0, { seq: ++seq, mx: 0, my: 0, ax: -150, ay: 0, buttons: 0, crop: 0, ...input });
    for (let i = 0; i < ticks; i++) w.step();
  };
  /** Too tough to die, so that it loses exactly what each weapon does. A tick later, as in a game, somebody has seen it. */
  const enemy = (x: number, y = 0, hp = 1000): void => {
    Object.assign(w.spawnEnemy(EnemyKind.Tick, x, y)!, { hp, cooldown: sec(60) });
    play({});
  };
  return { w, usage, play, enemy };
}

/** The life each crop took, when only one did. */
const only = (crop: number, life: number): number[] => CROPS.map((_, i) => (i === crop ? life : 0));
const NONE = only(-1, 0);

describe('what a team uses', () => {
  it('credits each weapon with the life it takes', () => {
    const sling = game();
    sling.enemy(-150);
    sling.play({ buttons: Btn.Fire }, 20);
    expect(sling.usage.damage).toEqual({ sling: PEBBLE.damage, crops: NONE, plants: 0 });

    const corn = game();
    corn.enemy(-180);
    corn.play({ buttons: Btn.Use, crop: Crop.Corn }, 20);
    expect(corn.usage.damage).toEqual({
      sling: 0,
      crops: only(Crop.Corn, CORN_SHOT.pellets * CORN_SHOT.damage),
      plants: 0,
    });

    const chili = game();
    chili.enemy(-150);
    chili.play({ buttons: Btn.Use, crop: Crop.Chili }, CHILI_CONE.burnTicks + 5);
    const burnt = CHILI_CONE.damage + (CHILI_CONE.burnPerSec * CHILI_CONE.burnTicks) / sec(1);
    expect(chili.usage.damage.crops[Crop.Chili]).toBeCloseTo(burnt);
    expect(chili.usage.damage).toMatchObject({ sling: 0, plants: 0 });

    const bomb = game();
    bomb.enemy(-150);
    bomb.enemy(-150, 30);
    bomb.play({ buttons: Btn.Use, crop: Crop.Pumpkin }, BOMB.flight + 5);
    expect(bomb.usage.damage).toEqual({ sling: 0, crops: only(Crop.Pumpkin, 2 * BOMB.damage), plants: 0 });
  });

  it('shares out what lands in the same tick', () => {
    const { usage, play, enemy } = game();
    enemy(-180);
    play({ buttons: Btn.Use | Btn.Fire, crop: Crop.Corn }, 20);
    const pellets = CORN_SHOT.pellets * CORN_SHOT.damage;
    expect(usage.damage.sling).toBeCloseTo(PEBBLE.damage);
    expect(usage.damage.crops[Crop.Corn]).toBeCloseTo(pellets);
  });

  it('counts the life an enemy had, not the strength of the blow', () => {
    const { usage, play, enemy } = game();
    enemy(-150, 0, 15);
    play({ buttons: Btn.Use, crop: Crop.Pumpkin }, BOMB.flight + 5);
    expect(usage.damage.crops[Crop.Pumpkin]).toBe(15);
  });

  it('credits the awakened plants with the parasites they trample', () => {
    const { w, usage, play, enemy } = game();
    enemy(-120, 20);
    Object.assign(w.spawnEnemy(EnemyKind.Pumpkin, -120, 0)!, { state: 'raise', age: 99 });
    play({});
    expect(usage.damage).toEqual({ sling: 0, crops: NONE, plants: 40 });
  });

  it('tells a ripe harvest from a restless one, and both from the ground', () => {
    const harvest = (stage: number) => {
      const { w, usage, play } = game();
      Object.assign(w.players.get(0)!.mover, PLOTS[0]);
      Object.assign(w.plots[0], { stage, crop: Crop.Corn });
      w.stock.fill(0);
      play({ buttons: Btn.Interact });
      return usage.harvested;
    };
    const units = CROPS[Crop.Corn].yield;
    expect(harvest(Stage.Ripe)).toEqual({ ripe: units, restless: 0, ground: 0 });
    expect(harvest(Stage.Restless)).toEqual({ ripe: 0, restless: units * RESTLESS_MULT, ground: 0 });

    const { w, usage, play } = game();
    w.stock.fill(0);
    w.pickups.push({ id: 900, crop: Crop.Chili, x: -200, y: 0, lives: [9], stays: false });
    play({});
    expect(usage.harvested).toEqual({ ripe: 0, restless: 0, ground: 1 });
  });

  it('counts the units shot, and those that vanish on the ground', () => {
    const { w, usage, play } = game();
    play({ buttons: Btn.Use, crop: Crop.Chili }, 20);
    expect(usage.shot).toEqual(only(Crop.Chili, 1));
    w.stock = only(Crop.Corn, BARN);
    w.dropPickup(Crop.Corn, -200, 0);
    w.dropPickup(Crop.Corn, 200, 0);
    play({}, PICKUP.life - 1);
    expect(usage.lost).toBe(0);
    play({});
    expect(usage).toMatchObject({ lost: 2, harvested: { ground: 0 } });
  });

  it('counts what a boss leaves, and how much of it somebody picks up', () => {
    const { w, usage, play } = game();
    play({});
    expect(usage.spoils).toBeNull();
    w.enemies = [];
    w.stock.fill(0);
    const { mover } = w.players.get(0)!;
    const fall = (x: number) => w.spoils.push({ x, y: 0, yields: 1, left: 1 });
    Object.assign(mover, { x: -200, y: 0 });
    fall(100);
    play({});
    expect(usage.spoils).toEqual({ left: 3, taken: 0 });
    Object.assign(
      mover,
      w.pickups.find(({ stays }) => stays)!,
    );
    play({});
    expect(usage.spoils).toEqual({ left: 3, taken: 1 });
    // Under the feet of somebody, it does not even touch the ground.
    Object.assign(mover, spoilAt({ x: 0, y: 0 }, 1));
    fall(0);
    play({});
    expect(usage.spoils).toEqual({ left: 6, taken: 2 });
    // What is left behind, nobody took.
    Object.assign(mover, { x: -200, y: 0 });
    Object.assign(w, { leg: Leg.Village, clock: DAY_TICKS - 1, choice: [] });
    play({});
    expect(w.leg).toBe(Leg.Road);
    expect(usage.spoils).toEqual({ left: 6, taken: 2 });
  });

  it('tells what the beast loses to hunger, bites and players who get up alone', () => {
    const { w, usage, play } = game();
    w.food = 0;
    play({}, sec(2));
    const spare = CROPS.reduce((sum, { food }) => sum + 5 * food, 0);
    expect(usage).toMatchObject({ bites: 0, alone: 0, spare });
    expect(usage.hungry).toBeCloseTo(2);

    w.food = 50;
    const { beastHp } = w;
    Object.assign(w.spawnEnemy(EnemyKind.Tick, 20, 0)!, { state: 'warn', age: 99 });
    play({});
    expect(usage.bites).toBeCloseTo(beastHp - w.beastHp);
    expect(usage.bites).toBeGreaterThan(0);
    w.enemies = [];

    const fallen = w.players.get(0)!;
    Object.assign(fallen, { hp: 0, downed: true });
    play({}, PLAYER.selfReviveTicks);
    expect(usage.alone).toBe(PLAYER.selfReviveBeastCost);
    expect(usage.down).toBeCloseTo(PLAYER.selfReviveTicks / sec(1), 1);
  });

  it('tells how long it had more than half of its food', () => {
    const { w, usage, play } = game();
    w.food = BEAST.foodMax / 2 + 1;
    play({});
    expect(usage.half).toBe(1);
    w.food = BEAST.foodMax / 2;
    play({}, 3);
    expect(usage.half).toBe(1 / 4);
  });

  it('tells what each crop does to the beast that eats it', () => {
    const { w, usage, play } = game();
    const [corn, chili, pumpkin] = CROPS;
    Object.assign(w, { food: 40, beastHp: BEAST.hp - pumpkin.effect!.heal! - 1 });
    const feed = (crop: number): void => {
      Object.assign(w.players.get(0)!.mover, MOUTH);
      play({ buttons: Btn.Interact, crop }, PLAYER.interactCooldown);
    };
    feed(Crop.Corn);
    expect(usage).toMatchObject({ fed: only(Crop.Corn, corn.food), haste: 0, healed: 0 });
    feed(Crop.Chili);
    // What it lacks is less than what the second one gives.
    feed(Crop.Pumpkin);
    feed(Crop.Pumpkin);
    play({}, chili.effect!.haste!);
    expect(usage.fed).toEqual(storeOf(corn.food, chili.food, 2 * pumpkin.food));
    expect(usage.haste).toBeCloseTo(chili.effect!.haste! / sec(1));
    expect(usage.healed).toBe(pumpkin.effect!.heal! + 1);
    // Hungry it does not walk, in a hurry or not.
    Object.assign(w, { food: 0, haste: 10 });
    play({}, 10);
    expect(usage.haste).toBeCloseTo(chili.effect!.haste! / sec(1));
  });

  it('tells how long somebody stands still, by day and by night', () => {
    const { w, usage, play } = game();
    const second = (input: Partial<PlayerInput>): void => {
      for (let i = 0; i < sec(1); i++) play(input);
    };
    second({ mx: 127 });
    expect([usage.idle, usage.idleAtNight]).toEqual([0, 0]);
    w.night = true;
    second({ mx: 127 });
    // The first half second is only a pause.
    second({});
    expect(usage.idle).toBe(0);
    expect(usage.idleAtNight).toBeCloseTo(0.25, 1);
  });

  it('tells in which biomes the days go by, also the one that is not over, and what each stretch was like', () => {
    const { w, usage, play } = game();
    w.route = Biome.Volcano;
    play({}, DAY_TICKS);
    expect(usage.days).toEqual([1, 0, 0]);
    const forest = { biome: Biome.Forest, life: BEAST.hp, waited: 0, stop: 0, given: 0 };
    expect(usage.stretches).toEqual([{ ...forest, seconds: expect.closeTo(60) as number, night: null, passed: false }]);
    // Nothing happens to the beast, nor does it get there.
    const pass = (ticks: number): void => {
      for (let i = 0; i < ticks; i++) {
        Object.assign(w, { beastHp: BEAST.hp, food: BEAST.foodMax, distance: 0 });
        play({});
      }
    };
    pass(NIGHT_TICKS);
    expect([w.day, usage.days]).toEqual([2, [2, 0, 0]]);
    Object.assign(w, { leg: Leg.Pass, clock: DAY_TICKS - 31 });
    play({}, 31);
    Object.assign(w, { clock: NIGHT_TICKS - 1, enemies: [], beastHp: 100 });
    play({});
    w.clock = DAY_TICKS - 30;
    Object.assign(w, { village: withRelic(RUINS, Biome.Ice), leg: Leg.Village, stock: storeOf(2, 0, 0), choice: [] });
    const [me] = w.players.values();
    Object.assign(me.mover, BUILDINGS[Building.Granary].at);
    for (let i = 0; i < 3; i++) {
      me.interactCd = 0;
      play({ buttons: Btn.Interact });
    }
    w.clock = DAY_TICKS - 1;
    play({});
    expect([w.day, usage.days]).toEqual([3, [2, 1, 0]]);
    expect(usage.stretches).toMatchObject([
      {
        night: 2,
        waited: expect.closeTo(1) as number,
        passed: true,
        stop: expect.closeTo(4 / sec(1)) as number,
        given: 2,
      },
      { biome: Biome.Volcano, life: 100 + (BEAST.hp - 100) * BEAST.rests, waited: 0, night: null, passed: false },
    ]);
    Object.assign(w, { stretch: STRETCHES - 1 });
    play({});
    Object.assign(w, { leg: Leg.Return, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    play({});
    expect(usage.stretches.at(-1)!.passed).toBe(true);
  });

  it('does not count as alone who gets up with help', () => {
    const { w, usage, play } = game(2);
    Object.assign(w.players.get(1)!, { hp: 0, downed: true });
    play({}, PLAYER.reviveTicks);
    expect(w.players.get(1)!.downed).toBe(false);
    expect(usage.alone).toBe(0);
    expect(w.beastHp).toBe(BEAST.hp);
  });
});

describe('the strategies', () => {
  const crops = ({ damage }: RunResult) => damage.crops.map((life) => life > 0),
    carried = (all: readonly number[]) => USUAL_SEEDS.map((crop) => all[crop]);
  it.each<[StrategyName, string, (r: RunResult) => unknown, unknown]>([
    ['inquieta', 'waits for the restless plant', (r) => [r.harvested.ripe, r.harvested.restless > 0], [0, true]],
    ['despierta', 'only harvests from the ground', (r) => [r.harvested.ripe, r.harvested.restless], [0, 0]],
    // The forest that comes back with the Queen has some of everything.
    [
      'maiz',
      'hardly has pumpkins to throw',
      ({ damage: { crops } }) => crops[Crop.Pumpkin] < 0.1 * crops[Crop.Corn],
      true,
    ],
    ['calabaza', 'throws pumpkins', (r) => crops(r)[Crop.Pumpkin], true],
    ['adaptativa', 'uses every weapon', (r) => r.damage.sling > 0 && carried(r.damage.crops).every(Boolean), true],
    // What opens a nest also reaches whoever is next to it.
    ['guarda', 'never fights with a crop', (r) => Math.max(...r.damage.crops) < 0.01 * r.damage.sling, true],
    ['sinComida', 'never feeds the beast, which starves', (r) => [r.fed, r.hungry > 60, r.won], [NONE, true, false]],
    ['sinGranja', 'never harvests', (r) => [r.harvested.ripe, r.harvested.restless, r.awakened], [0, 0, 0]],
    ['daChile', 'gives it all the chilli', (r) => [crops(r)[Crop.Chili], r.fed[Crop.Chili] > 0], [false, true]],
    ['daMaiz', 'gives it only corn', (r) => [r.fed[Crop.Corn] > 0, ...r.fed.slice(1)], [true, 0, 0, 0]],
    ['sinChile', 'gives it no chilli', (r) => [r.fed[Crop.Chili], r.fed[Crop.Pumpkin] > 0], [0, true]],
    ['temeraria', 'falls', (r) => r.downs > 0, true],
    [
      'soloLlora',
      'throws nothing but onions at the Queen',
      ({ hunt }) => hunt && [hunt.sling, hunt.tears > 0],
      [0, true],
    ],
  ])('%s %s', (name, _what, read, expected) => {
    // Throwing the few pumpkins of the start, or what the White Hunger drops, is not a choice of the farm.
    const result = playRun(2, 1, name, true, Difficulty.Normal, Biome.Forest);
    expect(read(result)).toEqual(expected);
  });

  it('madura harvests far more ripe plants than whoever decides each time', () => {
    // How long the fights are changes it from game to game, for both of them: from three ripe for each restless one to
    // twelve, and from one for every three to two.
    const share = (name: StrategyName): number => {
      const games = [1, 2, 3, 4].map((seed) => playRun(2, seed, name).harvested);
      const all = (stage: 'ripe' | 'restless'): number => games.reduce((sum, harvested) => sum + harvested[stage], 0);
      return all('ripe') / all('restless');
    };
    expect(share('madura')).toBeGreaterThan(4 * share('adaptativa'));
  });

  it('give the beast some of each when there is enough of everything', () => {
    // In the normal difficulty they hardly ever need it to hurry.
    const runs = [1, 2, 3].map((seed) => playRun(3, seed, 'adaptativa', true, Difficulty.Hard));
    expect(runs.some(({ fed }) => carried(fed).every(Boolean))).toBe(true);
    expect(runs.some(({ haste }) => haste > 0)).toBe(true);
  });

  it('lose nothing when everybody goes for a while, and are fewer when one is missing', () => {
    const { hash, ...all } = playRun(3, 1, 'adaptativa');
    const { hash: otherHash, ...away } = playRun(3, 1, 'todosFuera');
    expect(otherHash).not.toBe(hash);
    expect(away.won).toBe(all.won);
    // The game after coming back is another one: the beast may eat a little sooner or later.
    expect(Math.abs(away.seconds - all.seconds)).toBeLessThan(10);
    expect(playRun(2, 1, 'faltaUno').kills).toBeLessThan(0.9 * playRun(2, 1, 'adaptativa').kills);
  });

  it('are left alone for good when the third stretch starts, and not before', () => {
    const [team, left] = (['adaptativa', 'seQuedaSoloAntes'] as const).map((name) => playRun(2, 1, name));
    expect(left.stretches.slice(0, 2)).toEqual(team.stretches.slice(0, 2));
    const killed = ({ tale }: typeof team, third: boolean): number =>
      tale.days.reduce((sum, day) => sum + ((day.stretch === 2) === third ? day.killed : 0), 0);
    expect(killed(left, false)).toBe(killed(team, false));
    expect(killed(left, true)).toBeGreaterThan(0);
    expect(killed(left, true)).toBeLessThan(0.9 * killed(team, true));
  });

  it('play the same game with the same seed', () => {
    expect(playRun(3, 5, 'adaptativa')).toEqual(playRun(3, 5, 'adaptativa'));
  });
});
