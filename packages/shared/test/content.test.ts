import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parasiteFor } from '../src/systems/spawns.ts';
import {
  AWAKENED_MULT,
  Awakened,
  Boss,
  Btn,
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  LANDINGS,
  MINDS,
  MOUTH,
  Nest,
  PARASITES,
  PLOTS,
  Parasite,
  Phase,
  RESTLESS_MULT,
  SHOTS,
  STAYS,
  Shot,
  Stage,
  USES,
  World,
  decodeSnapshot,
  encodeSnapshot,
  launchFlight,
  sec,
  computeStats,
  slingshot,
  type CropKind,
  type ParasiteDef,
  type PlayerInput,
  type ShotKind,
} from '../src/index.ts';

// Rules for any crop, enemy or shot. New content is tested here without writing anything.

const crops = Object.entries(Crop);
const enemies = Object.entries(EnemyKind);

/** `crop`: one that they carry for sure. */
function playing(crop: CropKind = Crop.Corn): World {
  const w = new World(7);
  w.addPlayer(0);
  if (!w.seeds.includes(crop)) w.setSeeds([crop, ...w.seeds.slice(1)]);
  w.start();
  // The nests have their own tests.
  w.enemies = [];
  return w;
}
const AIM = { ax: 90, ay: 40 };
function act(w: World, crop: CropKind, buttons: number, at?: { x: number; y: number }): void {
  const p = w.players.get(0)!;
  if (at) Object.assign(p.mover, { x: at.x, y: at.y });
  p.interactCd = 0;
  const input: PlayerInput = { seq: 1, mx: 0, my: 0, ...AIM, buttons, crop };
  w.applyInput(0, input);
}

describe('identificadores', () => {
  it('los que ya existen no cambian nunca: están en la red y en las partidas grabadas', () => {
    expect(Crop).toMatchObject({ Corn: 0, Chili: 1, Pumpkin: 2 });
    expect(EnemyKind).toMatchObject({ Tick: 0, Wasp: 1, Locust: 2, Corn: 3, Chili: 4, Pumpkin: 5 });
    expect(Shot).toMatchObject({ Pebble: 0, Kernel: 1, Bomb: 2, Spit: 3, EnemyKernel: 4 });
  });

  it('cada uno sale de los reservados para los suyos', () => {
    const between = (ids: object, from: number, to: number): void => {
      for (const id of Object.values(ids).filter((n: number) => n > EnemyKind.Pumpkin)) {
        expect(id).toBeGreaterThanOrEqual(from);
        expect(id).toBeLessThanOrEqual(to);
      }
    };
    between(Parasite, 6, 10);
    between(Awakened, 11, 17);
    const { LastQueen, ...ofBiomes } = Boss;
    between(ofBiomes, 18, 20);
    expect(LastQueen).toBe(24);
    between(Nest, 21, 23);
    for (const ids of [Crop, EnemyKind, Shot]) expect(new Set(Object.values(ids)).size).toBe(Object.keys(ids).length);
    // The store is a list by id.
    expect(Object.values(Crop)).toEqual(CROPS.map((_, i) => i));
  });
});

describe.each(crops)('el cultivo %s', (_, crop) => {
  const def = CROPS[crop];

  it('se planta, se riega, crece, se cosecha y da de comer', () => {
    const w = playing(crop);
    const { stock } = w;
    act(w, crop, Btn.Interact, PLOTS[0]);
    act(w, crop, Btn.Interact);
    expect(w.plots[0]).toMatchObject({ stage: Stage.Growing, crop });
    for (const [stage, ticks, times] of [
      [Stage.Ripe, def.grow, 1],
      [Stage.Restless, def.ripe, RESTLESS_MULT],
    ]) {
      for (let i = 0; i < ticks; i++) w.step();
      expect(w.plots[0].stage).toBe(stage);
      stock.fill(0);
      const before = stock[crop];
      const plot = { ...w.plots[0] };
      act(w, crop, Btn.Interact, PLOTS[0]);
      expect(stock[crop]).toBe(before + def.yield * times);
      w.plots[0] = plot;
    }

    Object.assign(w, { food: 10, beastHp: 100, haste: 0 });
    const before = stock[crop];
    act(w, crop, Btn.Interact, MOUTH);
    expect([w.food, stock[crop]]).toEqual([10 + def.food, before - 1]);
    // Only what it declares.
    const { heal = 0, haste = 0, weeps } = def.effect ?? {};
    expect([w.beastHp, w.haste, w.tearful]).toEqual([100 + heal, haste, weeps?.lasts ?? 0]);
  });

  it('si despierta es su planta, y al morir suelta el triple de lo mismo', () => {
    const w = playing(crop);
    w.plots[0] = {
      stage: Stage.Restless,
      crop,
      t: def.restless - 1,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
    w.step();
    expect(w.enemies.map((e) => e.kind)).toEqual([def.awakened]);
    w.killEnemy(w.enemies[0]);
    const left = w.pickups.flatMap((k) => k.lives.map(() => k.crop));
    expect(left).toEqual(Array(def.yield * AWAKENED_MULT).fill(crop));
  });

  it('al usarlo gasta una unidad y se nota, y el cliente enseña los mismos disparos que salen', () => {
    const w = playing(crop);
    w.stock[crop] = 2;
    w.spawnEnemy(EnemyKind.Tick, 60, 40);
    act(w, crop, Btn.Use, { x: 0, y: 40 });
    expect(w.stock[crop]).toBe(1);
    expect(w.projectiles.length + w.events.length).toBeGreaterThan(0);

    const p = w.players.get(0)!;
    const shown = (def.volley?.(p, AIM, w.statsOf(0)) ?? []).map((shot) => ({
      owner: 0,
      radius: 0,
      leaves: 0,
      ...shot,
    }));
    const fired = w.projectiles.filter((s) => SHOTS[s.kind].predicted);
    expect(fired.map(({ id: _id, struck: _none, ...shot }) => shot)).toEqual(shown);
    expect(shown.every((s) => SHOTS[s.kind].predicted)).toBe(true);
  });
});

describe('las noches', () => {
  /** Those of a game that goes well. */
  const NIGHTS = [1, 2, 3];
  const DRAWS = 10_000;
  /** How many times out of DRAWS each one comes. */
  const comers = (night: number): Map<number, number> => {
    const times = new Map<number, number>();
    for (let i = 0; i < DRAWS; i++) {
      const { kind } = parasiteFor(night, (i + 0.5) / DRAWS);
      times.set(kind, (times.get(kind) ?? 0) + 1);
    }
    return times;
  };

  it.each(Object.entries(Parasite))('traen al parásito %s tanto como dice su peso', (_, kind) => {
    const weightOf = (def: ParasiteDef, night: number): number => def.nights[night - 1] ?? def.nights.at(-1)!;
    const { def: own } = PARASITES.find((p) => p.kind === kind)!;
    for (const night of NIGHTS) {
      const total = PARASITES.reduce((sum, { def }) => sum + weightOf(def, night), 0);
      const share = weightOf(own, night) / total;
      expect((comers(night).get(kind) ?? 0) / DRAWS).toBeCloseTo(share, 3);
    }
    expect(NIGHTS.some((night) => weightOf(own, night) > 0)).toBe(true);
  });
});

describe('a un enemigo intocable', () => {
  const UNDER = 200 as EnemyKind;
  beforeAll(() => {
    const states = { under: { untouchable: true }, out: {} } as const;
    Object.assign(ENEMIES, { [UNDER]: { ...ENEMIES[EnemyKind.Tick], states } });
    Object.assign(MINDS, { [UNDER]: { think() {} } });
  });
  afterAll(() => {
    for (const registry of [ENEMIES, MINDS]) Reflect.deleteProperty(registry, UNDER);
  });

  /** What is left of it after a blow, with another one on top. */
  function after(state: string, blow: (w: World) => void) {
    const w = playing();
    const e = w.spawnEnemy(UNDER, 90, 40)!;
    e.state = state;
    Object.assign(w.spawnEnemy(EnemyKind.Tick, 92, 40)!, { cooldown: 99 });
    act(w, Crop.Corn, 0, { x: 40, y: 40 });
    blow(w);
    for (let i = 0; i < sec(1); i++) w.step();
    const { x, y, hp, burn, hurt } = e;
    return { x, y, hp, burn, hurt };
  }
  const unhurt = { x: 90, y: 40, hp: ENEMIES[EnemyKind.Tick].hp, burn: 0, hurt: 0 };
  const use = (crop: CropKind) => (w: World) => {
    w.stock[crop] = 1;
    act(w, crop, Btn.Use);
  };

  it.each(crops)('no le hace nada %s', (_, crop) => {
    expect(after('under', use(crop))).toEqual(unhurt);
  });

  it('ni la honda, ni lo pisa una planta despierta, ni un golpe que no lo compruebe', () => {
    expect(after('under', (w) => act(w, Crop.Corn, Btn.Fire))).toEqual(unhurt);
    const slam = { state: 'raise', age: 99 };
    expect(after('under', (w) => void Object.assign(w.spawnEnemy(EnemyKind.Pumpkin, 90, 60)!, slam))).toEqual(unhurt);
    expect(after('under', (w) => w.hurtEnemy(w.enemies[0], 9, 1, 0, 50, 0))).toEqual(unhurt);
  });

  it('un disparo le pasa por encima y da al de detrás', () => {
    const w = playing();
    w.spawnEnemy(UNDER, 70, 0);
    const behind = w.spawnEnemy(EnemyKind.Tick, 100, 0)!;
    act(w, Crop.Corn, 0, { x: 40, y: 0 });
    w.shoot(slingshot(0, computeStats([])), 0, 40, 0);
    for (let i = 0; i < sec(0.5); i++) w.step();
    expect(behind.hp).toBeLessThan(behind.maxHp);
  });

  it('pero todo eso hiere al que sí se puede tocar', () => {
    const hits = [use(Crop.Corn), use(Crop.Chili), use(Crop.Pumpkin), (w: World) => act(w, Crop.Corn, Btn.Fire)];
    for (const blow of hits) expect(after('out', blow).hp).toBeLessThan(unhurt.hp);
  });
});

it('lo que dispara un cultivo, o lo que hace sin disparar, está en un solo sitio', () => {
  const without = CROPS.flatMap((crop, id) => ('volley' in crop ? [] : String(id)));
  expect(Object.keys(USES)).toEqual(without);
});

it('lo que hace un disparo al caer, o mientras sigue en el suelo, lo tienen los que lo dicen', () => {
  const those = (says: 'lands' | 'stays'): string[] =>
    Object.keys(SHOTS).filter((kind) => SHOTS[+kind as ShotKind][says]);
  expect([Object.keys(LANDINGS), Object.keys(STAYS)]).toEqual([those('lands'), those('stays')]);
});

it('la honda sale del jugador y el cliente la enseña sin esperar', () => {
  const w = playing();
  act(w, Crop.Corn, Btn.Fire);
  const { mover, aim } = w.players.get(0)!;
  expect(w.projectiles).toHaveLength(1);
  expect(w.projectiles[0]).toMatchObject(launchFlight(slingshot(aim, computeStats([])), mover.x, mover.y));
  expect(SHOTS[w.projectiles[0].kind].predicted).toBe(true);
});

// A nest hurts nobody: what comes out of it does. See nests.test.ts.
const attackers = enemies.filter(([, kind]) => ENEMIES[kind].family !== 'nest');

describe.each(attackers)('el enemigo %s', (_, kind) => {
  it.each([false, true])('ataca durante medio minuto sin romper nada (jugador caído: %s)', (downed) => {
    const w = playing();
    const e = w.spawnEnemy(kind, 120, 30)!;
    Object.assign(w.plots[0], { stage: Stage.Dry });
    let hurt = 0;
    const { states } = ENEMIES[kind];
    expect(Object.keys(states)[0]).toBe(e.state);
    for (let i = 0; i < sec(30); i++) {
      Object.assign(w.players.get(0)!, { hp: 100, downed, downT: 0 });
      Object.assign(w, { beastHp: 200, food: 50, night: true, clock: 0 });
      Object.assign(e, { hp: 50 });
      w.step();
      hurt += w.events.filter((v) => v.type === Ev.PlayerHurt || v.type === Ev.HeartHurt || v.type === Ev.Eaten).length;
      const seen = decodeSnapshot(encodeSnapshot(w));
      expect(seen.enemies.get(e.id)).toMatchObject({ kind, state: e.state, age: Math.min(255, e.age) });
      // One that its file does not declare, or that it does not end in time.
      expect(states).toHaveProperty(e.state);
      expect(e.age).toBeLessThan(states[e.state].ticks ?? Infinity);
      expect([e.x, e.y, w.beastHp, ...w.stock].every(Number.isFinite)).toBe(true);
      w.events.length = 0;
    }
    expect(w.phase).toBe(Phase.Playing);
    expect(hurt).toBeGreaterThan(0);
  });
});

describe.each(enemies)('el enemigo %s', (_, kind) => {
  it('lo que duran sus estados cabe en un snapshot', () => {
    const { states } = ENEMIES[kind];
    expect(Object.keys(states).length).toBeLessThanOrEqual(32);
    for (const { ticks = 1 } of Object.values(states)) {
      expect(ticks).toBeGreaterThan(0);
      expect(ticks).toBeLessThanOrEqual(255);
    }
  });

  it('al morir cuenta para quien lo mató', () => {
    const w = playing();
    const e = w.spawnEnemy(kind, 120, 30)!;
    // Not with a blow: it may be born where nothing touches it.
    e.lastHitBy = 0;
    w.killEnemy(e);
    w.step();
    expect(w.players.get(0)!.kills).toBe(1);
    expect(w.enemies).toEqual([]);
    expect(ENEMIES[kind].radius).toBeGreaterThan(0);
  });
});
