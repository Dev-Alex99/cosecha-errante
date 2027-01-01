import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BEAST,
  DT,
  CROPS,
  Crop,
  EnemyKind,
  Phase,
  Shot,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Snapshot,
} from '@ce/shared';
import { SWALLOWS } from '../src/entities/beast.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import { SUNRISE } from '../src/entities/gate.ts';
import { PLAYER_CARDS, bearingOf } from '../src/entities/player.ts';
import { BRAMBLE } from '../src/entities/bramble.ts';
import { CRADLE } from '../src/entities/upgrades/patience.ts';
import { StateSounds } from '../src/sound/states.ts';
import './all-cards.ts';

const heard = vi.hoisted((): string[] => []);
const said = vi.hoisted((): { cue: string; from: Record<string, unknown> }[] => []);
const gone = vi.hoisted((): number[] => []);
const scenes = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play(cue: string, from: Record<string, unknown> = {}) {
    said.push({ cue, from });
    // What the beast does goes on by itself.
    if (!cue.startsWith('beast') && cue !== 'silent') heard.push(cue);
  },
  silence: (id: number) => void gone.push(id),
  setScene: (scene: string) => void scenes.push(scene),
}));

/** Every state of these says its own name, so that what is heard is what starts. */
const speaks = [...Object.values(PLAYER_CARDS), ENEMY_CARDS[EnemyKind.Tick], CROP_CARDS[Crop.Corn]];
const named = speaks.map(({ sounds }) => sounds);
const before = named.map((sounds) => ({ ...sounds }));
beforeEach(() => {
  heard.length = said.length = gone.length = scenes.length = 0;
  for (const sounds of named) for (const state of Object.keys(sounds)) Object.assign(sounds, { [state]: state });
});
afterEach(() => named.forEach((sounds, i) => Object.assign(sounds, before[i])));

function alone(): World {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  w.plots.forEach((plot) => (plot.stage = Stage.Empty));
  return w;
}
const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));

it('cada estado de un enemigo suena una vez, cuando se ve empezar', () => {
  const w = alone();
  w.spawnEnemy(EnemyKind.Tick, 30, 0);
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  const sounds = new StateSounds();
  let a = see(w);
  const lived = ['rest', 'walk'];
  for (let i = 0; i < sec(1.5); i++) {
    const { state } = w.enemies[0];
    w.step();
    const b = see(w);
    const onScreen = [...lived];
    if (w.enemies[0].state !== state) lived.push(w.enemies[0].state);
    sounds.update({ a, b, t: 0 }, 0);
    // What has just arrived is not on the screen yet.
    expect(heard).toEqual(onScreen);
    sounds.update({ a, b, t: 1 }, 0);
    sounds.update({ a, b, t: 1 }, 0);
    expect(heard).toEqual(lived);
    a = b;
  }
  expect(lived).toContain('strike');
});

it('las plantas y los jugadores también, y quien se va y vuelve empieza de nuevo', () => {
  const w = alone();
  const sounds = new StateSounds();
  const update = (): string[] => {
    const b = see(w);
    heard.length = 0;
    sounds.update({ a: b, b, t: 1 }, 0);
    return [...heard];
  };
  const plot = w.plots[w.plots.length - 1];
  expect(update()).toEqual(['rest']);
  Object.assign(plot, { stage: Stage.Growing, crop: Crop.Corn, t: 0 });
  expect(update()).toEqual(['sprout']);
  plot.t = Math.round(CROPS[Crop.Corn].grow * 0.7);
  expect(update()).toEqual(['tall']);
  Object.assign(plot, { stage: Stage.Ripe, crop: Crop.Corn, t: 0 });
  expect(update()).toEqual(['ripe']);
  plot.t = Math.round(CROPS[Crop.Corn].ripe * 0.9);
  expect(update()).toEqual([]);
  plot.stage = Stage.Empty;
  w.players.get(0)!.downed = true;
  expect(update()).toEqual(['down']);
  plot.stage = Stage.Ripe;
  expect(update()).toEqual(['ripe']);
});

it.each([
  ['cesta de quien tiene paciencia', CRADLE.sound, { patience: 1.5 }],
  ['zarza de quien tiene semilla brava', BRAMBLE.sound, { wild: true }],
])('la %s suena al aparecer, una vez, y no si ya estaba al llegar', (_, sound, has) => {
  const w = alone(),
    sounds = new StateSounds();
  const starts = (b = see(w)): number => {
    heard.length = 0;
    sounds.update({ a: b, b, t: 1 }, 0);
    return heard.filter((cue) => cue === sound).length;
  };
  const [old, plot, plain] = w.plots;
  const water = (one: typeof plot, more: object): void =>
    void Object.assign(one, { stage: Stage.Growing, crop: Crop.Corn, t: 0, patience: 1, wild: false, ...more });
  water(old, has);
  expect(starts()).toBe(0);
  water(plot, has);
  water(plain, {});
  expect([starts(), starts()]).toEqual([1, 0]);
  // It is still the same one when the plant ripens, and another one after it.
  plot.stage = Stage.Ripe;
  expect(starts()).toBe(0);
  Object.assign(plot, { stage: Stage.Empty, wild: false });
  expect([starts(), water(plot, has), starts()]).toEqual([0, undefined, 1]);
});

it('de quien ya no está no se acuerda, aunque otro lleve luego su número', () => {
  const w = alone();
  w.spawnEnemy(EnemyKind.Tick, 200, 0);
  w.projectiles.push({
    id: 900,
    kind: Shot.Spit,
    owner: 255,
    x: 90,
    y: 0,
    vx: 0,
    vy: 0,
    life: 9,
    damage: 0,
    hits: 1,
    struck: 0,
  });
  const all = see(w),
    nobody = { ...all, players: [], enemies: new Map(), shots: new Map() };
  const sounds = new StateSounds();
  for (const s of [all, nobody, all]) sounds.update({ a: s, b: s, t: 1 }, 0);
  const once = ['rest', 'walk', SHOT_CARDS[Shot.Spit].sound];
  expect(heard).toEqual([...once, ...once]);
});

it('un jugador que esquiva no anda, y uno caído no hace nada más', () => {
  const player = { ...see(alone()).players[0], moving: true };
  expect(bearingOf(player, false, Phase.Playing)).toBe('walk');
  expect(bearingOf({ ...player, dashT: 3 }, false, Phase.Playing)).toBe('dash');
  expect(bearingOf({ ...player, dashT: 3, downed: true }, false, Phase.Playing)).toBe('down');
});

it('un disparo suena al salir', () => {
  const w = alone();
  const sounds = new StateSounds();
  const kind = Shot.Spit;
  w.projectiles.push({ id: 900, kind, owner: 255, x: 90, y: 0, vx: 0, vy: 0, life: 9, damage: 0, hits: 1, struck: 0 });
  const b = see(w);
  for (let i = 0; i < 3; i++) sounds.update({ a: b, b, t: 1 }, 0);
  expect(heard.filter((cue) => cue === SHOT_CARDS[kind].sound)).toHaveLength(1);
});

describe('el aviso de un golpe', () => {
  /** A tick about to bite, seen by both players: number 0, at that distance to its left, and number 1. */
  function warned({ distance = 15, other = 500, age = 0, kind = EnemyKind.Tick as EnemyKind, state = 'warn' } = {}) {
    const w = new World(1);
    for (const id of [0, 1]) w.addPlayer(id);
    w.start();
    w.enemies = [];
    Object.assign(w.players.get(0)!.mover, { x: 100 - distance, y: 0 });
    Object.assign(w.players.get(1)!.mover, { x: 100 + other, y: 0 });
    const enemy = w.spawnEnemy(kind, 100, 0)!;
    Object.assign(enemy, { state, age });
    const from = (me: number): Record<string, unknown> => {
      said.length = 0;
      const b = see(w);
      new StateSounds().update({ a: b, b, t: 1 }, me);
      return said.find((one) => one.from.maker === enemy.id)!.from;
    };
    return { w, enemy, from };
  }

  it('es para quien está más cerca y en pie, y suena donde está el enemigo', () => {
    const { w, enemy, from } = warned();
    expect(from(0)).toEqual({ x: enemy.x, y: enemy.y, maker: enemy.id, aimed: true, late: 0 });
    expect(from(1).aimed).toBe(false);
    for (const change of [{ downed: true }, { downed: false, absent: true }]) {
      Object.assign(w.players.get(0)!, change);
      expect(from(0).aimed).toBe(false);
    }
  });

  it('no es para nadie si va contra la bestia o contra una planta', () => {
    expect(warned({ distance: 61 }).from(0).aimed).toBe(true);
    // Farther than that, a tick is biting the heart.
    expect(warned({ distance: 63 }).from(0).aimed).toBe(false);
    expect(warned({ kind: EnemyKind.Wasp, distance: 100 }).from(0).aimed).toBe(true);
    expect(warned({ kind: EnemyKind.Locust, state: 'eat' }).from(0).aimed).toBe(false);
    expect(warned({ state: 'walk' }).from(0).aimed).toBe(false);
    expect(warned({ kind: EnemyKind.NestQueen, state: 'gape' }).from(0).shared).toBe(true);
  });

  it.each([
    [EnemyKind.Corn, 'warn'],
    [EnemyKind.Chili, 'brace'],
    [EnemyKind.Pumpkin, 'raise'],
  ])('de la planta despierta %i, en %s, va contra quien está cerca por lejos que esté', (kind, state) => {
    expect(warned({ kind, state, distance: 200 }).from(0).aimed).toBe(true);
  });

  it('si se ve empezado, empieza por donde va; lo que no tiene final no llega tarde', () => {
    expect(warned({ age: 2 }).from(0).late).toBe(0);
    expect(warned({ age: 6 }).from(0).late).toBeCloseTo(6 / sec(1));
    expect(warned({ age: 6, state: 'walk' }).from(0).late).toBe(0);
  });

  it('tras una pausa sigue por donde iba, y lo que no tiene final no empieza otra vez', () => {
    const { w, enemy } = warned({ age: 6 });
    const walker = w.spawnEnemy(EnemyKind.Tick, -200, 0)!;
    walker.state = 'walk';
    const sounds = new StateSounds();
    const look = (): unknown[] => {
      said.length = 0;
      const b = see(w);
      sounds.update({ a: b, b, t: 1 }, 0);
      return said.filter(({ from }) => from.maker !== undefined).map(({ from }) => [from.maker, from.late]);
    };
    const late = 6 / sec(1);
    expect(look()).toEqual([
      [enemy.id, late],
      [walker.id, 0],
    ]);
    expect(look()).toEqual([]);
    sounds.resume();
    expect(look()).toEqual([[enemy.id, late]]);
    expect(look()).toEqual([]);
  });

  it('se calla cuando el enemigo ya no está', () => {
    const { w, enemy } = warned();
    const sounds = new StateSounds();
    const look = (): void => {
      const b = see(w);
      sounds.update({ a: b, b, t: 1 }, 0);
    };
    look();
    look();
    expect(gone).toEqual([]);
    w.enemies.length = 0;
    look();
    look();
    expect(gone).toEqual([enemy.id]);
  });
});

describe('lo que sigue mientras dura', () => {
  /** Lives that many seconds drawing twice for each tick, and returns how many times each sound was heard. */
  function live(w: World, seconds: number, before = (): void => {}): Map<string, number> {
    const sounds = new StateSounds();
    let a = see(w);
    said.length = 0;
    for (let i = 0; i < sec(seconds); i++) {
      before();
      w.step();
      const b = see(w);
      for (const t of [0.5, 1]) sounds.update({ a, b, t }, 0);
      a = b;
    }
    const times = new Map<string, number>();
    for (const { cue } of said) times.set(cue, (times.get(cue) ?? 0) + 1);
    return times;
  }

  it('los pasos de quien anda, y ninguno de quien para', () => {
    const w = alone();
    const player = w.players.get(0)!;
    const walking = live(w, 2.1, () => (player.moving = true)).get('walk')!;
    expect(walking).toBeGreaterThanOrEqual(9);
    expect(walking).toBeLessThanOrEqual(11);
    expect(live(w, 1, () => (player.moving = false)).has('walk')).toBe(false);
    // Whoever starts again takes the first step at once, however long the last one was cut.
    let tick = 0;
    // One step, 0.1 s still and off again.
    const twice = live(w, 0.3, () => (player.moving = tick++ < 3 || tick > 6));
    expect(twice.get('walk')).toBe(2);
  });

  it('la bestia pisa mientras anda, y con hambre se queja una vez y se para', () => {
    const w = alone();
    w.food = 60;
    const fed = live(w, 5.6);
    const steps = fed.get('beastStep')!;
    expect(fed.has('beastHungry')).toBe(false);
    expect(steps).toBeGreaterThanOrEqual(3);
    expect(steps).toBeLessThanOrEqual(5);
    const hungry = live(w, 4, () => (w.food = 0));
    expect(hungry.has('beastStep')).toBe(false);
    expect(hungry.get('beastHungry')).toBe(1);
    // What it ate sends it off at a run.
    w.food = 60;
    const running = (seconds: number) => live(w, seconds, () => (w.haste = 60)).get('beastRun');
    // Not while it is still on its way to its mouth.
    expect(running((SWALLOWS - 2) * DT)).toBeUndefined();
    expect(running(1)).toBe(1);
    // Being well fed is heard too, once.
    const content = alone();
    content.food = 50;
    live(content, 1);
    expect(live(content, 1, () => (content.food = 90)).get('beastSnort')).toBe(1);
    // A chilli is one sound, and not also that of a trot, even if with it the beast is well fed.
    for (const food of [50, BEAST.wellFed + 2]) {
      const other = alone();
      other.food = 50;
      live(other, 1);
      let given = false;
      const eaten = live(other, 1, () => {
        if (!given) Object.assign(other, { food, haste: 120 });
        given = true;
      });
      expect([eaten.get('beastSnort'), eaten.get('beastRun')]).toEqual([undefined, 1]);
    }
    // Once the game is over it no longer matters.
    w.phase = Phase.Lost;
    expect(live(w, 1).has('beastHungry')).toBe(false);
  });
});

it('la música sigue a la partida, y el final suena una vez', () => {
  const w = alone();
  const sounds = new StateSounds();
  const look = (change: object): void => {
    Object.assign(w, change);
    const b = see(w);
    for (let i = 0; i < 2; i++) sounds.update({ a: b, b, t: 1 }, 0);
  };
  look({ night: false });
  w.tick += sec(SUNRISE.from) + 1;
  look({ night: true });
  look({ phase: Phase.Won });
  // It comes with the sun, a moment after.
  expect(heard).not.toContain('victory');
  w.tick += sec(SUNRISE.from) + 1;
  look({ phase: Phase.Won });
  look({ phase: Phase.Lost });
  expect(scenes.filter((scene, i) => scene !== scenes[i - 1])).toEqual(['day', 'night', 'won', 'lost']);
  expect(heard.filter((cue) => cue === 'victory' || cue === 'defeat')).toEqual(['victory', 'defeat']);
});

it('con la Reina la música es otra, y desde debajo del caparazón se oye apagada', () => {
  const w = alone();
  w.night = true;
  const queen = w.spawnEnemy(EnemyKind.NestQueen, 0, -100)!;
  const sounds = new StateSounds();
  const look = (state: string, age: number): string => {
    Object.assign(queen, { state, age });
    const b = see(w);
    sounds.update({ a: b, b, t: 1 }, 0);
    return scenes.at(-1)!;
  };
  expect([look('climb', 5), look('climb', 90), look('walk', 0), look('dive', 20)]).toEqual([
    'beneath',
    'boss',
    'boss',
    'beneath',
  ]);
});

it('lo que un golpe interrumpe a la Reina deja de sonar', () => {
  const w = alone();
  const queen = w.spawnEnemy(EnemyKind.NestQueen, 0, -100)!;
  const sounds = new StateSounds();
  const look = (state: string): void => {
    Object.assign(queen, { state, age: 3 });
    const b = see(w);
    gone.length = 0;
    for (let i = 0; i < 2; i++) sounds.update({ a: b, b, t: 1 }, 0);
  };
  look('eat');
  look('reel');
  expect(gone).toEqual([queen.id]);
});

it('lo que ya crecía cuando llega este jugador no suena', () => {
  const w = alone();
  Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
  const sounds = new StateSounds();
  const look = (): string[] => {
    const b = see(w);
    heard.length = 0;
    sounds.update({ a: b, b, t: 1 }, 0);
    return heard.filter((cue) => cue !== 'rest');
  };
  expect(look()).toEqual([]);
  w.plots[0].stage = Stage.Restless;
  expect(look()).toEqual(['restless']);
  // On another connection, whatever happened meanwhile.
  w.plots[0].stage = Stage.Ripe;
  sounds.forget();
  expect(look()).toEqual([]);
});

it('quien arde crepita mientras dura, haga lo que haga, y se calla al apagarse', () => {
  const w = alone();
  const enemy = w.spawnEnemy(EnemyKind.Locust, 200, 0)!;
  const { sound } = ENEMY_CARDS[EnemyKind.Locust].burning;
  const sounds = new StateSounds();
  let a = see(w);
  const crackles = (seconds: number, burning: boolean): number => {
    said.length = 0;
    for (let i = 0; i < sec(seconds); i++) {
      w.tick++;
      const s = see(w);
      const b = { ...s, enemies: new Map([[enemy.id, { ...s.enemies.get(enemy.id)!, burning }]]) };
      for (const t of [0.5, 1]) sounds.update({ a, b, t }, 0);
      a = b;
    }
    return said.filter(({ cue, from }) => cue === sound && from.maker === enemy.id).length;
  };
  expect(crackles(1, false)).toBe(0);
  const burning = crackles(2, true);
  expect(burning).toBeGreaterThanOrEqual(5);
  expect(burning).toBeLessThanOrEqual(7);
  expect(crackles(1, false)).toBe(0);
});

it('lo que trae la noticia siguiente no suena hasta que la pantalla llega', () => {
  const w = alone();
  const a = see(w);
  w.spawnEnemy(EnemyKind.Tick, 200, 0);
  w.projectiles.push({
    id: 900,
    kind: Shot.Spit,
    owner: 255,
    x: 90,
    y: 0,
    vx: 0,
    vy: 0,
    life: 9,
    damage: 0,
    hits: 1,
    struck: 0,
  });
  Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
  w.tick += 4;
  const b = see(w);
  const sounds = new StateSounds();
  sounds.update({ a, b, t: 0 }, 0);
  sounds.update({ a, b, t: 0.5 }, 0);
  expect(heard).toEqual(['rest']);
  sounds.update({ a, b, t: 1 }, 0);
  expect(heard.toSorted()).toEqual(['rest', 'ripe', 'walk', SHOT_CARDS[Shot.Spit].sound].toSorted());
});

it('levantar a un compañero se oye, y solo si se está parado a su lado', () => {
  const w = alone();
  w.addPlayer(1);
  const [me, mate] = [w.players.get(0)!, w.players.get(1)!];
  Object.assign(mate, { downed: true });
  const sounds = new StateSounds();
  const at = (distance: number, moving = false): string[] => {
    Object.assign(me.mover, { x: mate.mover.x + distance, y: mate.mover.y });
    me.moving = moving;
    const b = see(w);
    heard.length = 0;
    sounds.update({ a: b, b, t: 1 }, 0);
    return [...heard];
  };
  expect(at(90)).toEqual(['rest', 'down']);
  expect(at(10)).toEqual(['help']);
  expect(at(10, true)).toEqual(['walk']);
  expect(at(90)).toEqual(['rest']);
});

it('lo que hace este jugador se oye donde él se ve, y lo de los demás donde están', () => {
  const w = alone();
  w.addPlayer(1);
  Object.assign(w.players.get(0)!.mover, { x: 10, y: 20 });
  Object.assign(w.players.get(1)!.mover, { x: 30, y: 40 });
  const b = see(w);
  new StateSounds().update({ a: b, b, t: 1, x: 12, y: 23 }, 0);
  expect(said.filter(({ cue }) => cue === 'rest').map(({ from }) => from)).toEqual([
    { x: 12, y: 23 },
    { x: 30, y: 40 },
  ]);
});
