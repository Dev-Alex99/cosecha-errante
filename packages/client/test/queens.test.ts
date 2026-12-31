import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BEAST,
  Biome,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  LAST_NIGHT,
  Leg,
  NIGHT_TICKS,
  QUEEN,
  STRETCHES,
  Shot,
  Stage,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type BiomeId,
  type BossKind,
  type EnemyView,
  type PlayerView,
  type Snapshot,
} from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { PACKS, type PackName } from '../src/art/drawing.ts';
import { lengthOf } from '../src/art/timeline.ts';
import { OF_EACH_BOSS } from '../src/coming.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { FOREST } from '../src/entities/land.ts';
import { FALSE_DAWN } from '../src/entities/pass.ts';
import { PASS_NEWS, pass } from '../src/entities/passing.ts';
import { laneOf, victimOf } from '../src/entities/victim.ts';
import { passing } from '../src/passing.ts';
import { Behind, LINGERS } from '../src/render/behind.ts';
import { Bosses } from '../src/render/boss.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Farewell } from '../src/render/farewell.ts';
import { Lane } from '../src/render/lane.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Way } from '../src/render/way.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

const heard: unknown[][] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (...cue: unknown[]) => void heard.push(cue) }));

const source = new TextureSource({ width: 2048, height: 2048 });
const clips = packedClips(source);
const QUEENS = [EnemyKind.NestQueen, EnemyKind.LastQueen] as const;

let scene: Scene, done: string[];
beforeEach(() => {
  done = [];
  const fx = { add() {}, puff: () => done.push('puff'), flash: () => done.push('flash'), jolt() {} };
  scene = {
    assets: { sprite: () => Texture.EMPTY, clip: (name) => clips.get(name)! } as Partial<Assets>,
    layers: new Layers(),
    lights: { add() {} },
    fx,
    calm: false,
    time: 0,
    frame: 0,
  } as unknown as Scene;
});

const queen = (more: Partial<EnemyView> = {}): EnemyView =>
  ({ id: 1, kind: EnemyKind.NestQueen, x: -100, y: 0, hp: 0.3, state: 'aim', age: 0, ...more }) as EnemyView;
const END = { id: 9, kind: Shot.Rush, owner: 0, x: 100, y: 0, life: 9 };
const seen = (e: EnemyView, players: Partial<PlayerView>[] = [], rush = true): Snapshot =>
  ({
    tick: 2,
    players,
    enemies: new Map([[e.id, e]]),
    shots: new Map(rush ? [[END.id, END]] : []),
  }) as unknown as Snapshot;

/** Once all of its code has arrived. */
function everyone(): Enemies {
  const enemies = new Enemies(scene),
    bosses = new Bosses(scene);
  bosses.addFury(new Lane(scene.assets, scene.layers), new Farewell(scene));
  enemies.bosses = bosses;
  return enemies;
}

it.each(QUEENS)('cada cosa que hace %s se ve entera en el tiempo que dura', (kind) => {
  const states = ENEMIES[kind].states as Record<string, { ticks?: number }>;
  for (const [state, { clip, pace }] of Object.entries(ENEMY_CARDS[kind].clips)) {
    const { ticks } = states[state],
      { timeline } = clips.get(clip)!;
    if (timeline.loop || ticks === undefined) continue;
    // A warning may start with its clip already begun, but nothing of a blow is left without being seen.
    const long = pace === 'toBlow' ? timeline.blow : pace === 'fromBlow' ? lengthOf(timeline) - timeline.blow : null;
    const fits = long === null ? lengthOf(timeline) === ticks : long > ticks * 0.6;
    expect([state, fits]).toEqual([state, true]);
  }
});

it.each(QUEENS)(
  'cada paso de %s levanta polvo y suena cuando cae su peso, con vestido y sin él, y quieta no',
  (kind) => {
    const enemies = everyone();
    let puffs = 0;
    Object.assign(scene.fx, { puff: () => (puffs += 1), jolt() {}, add() {} });
    const steps = (state: string, dx: number, every: number): number => {
      puffs = 0;
      heard.length = 0;
      for (let i = 0; i < every * 4; i++) {
        scene.time += 1 / TICK_RATE;
        const [a, b] = [0, dx].map((x) => seen(queen({ kind, state, x }), [], false));
        enemies.draw({ a, b, t: 1, me: 0, x: 0, y: 0 } as unknown as FrameData);
      }
      const falls = heard.filter(([sound]) => sound === 'queenStep');
      expect(falls).toHaveLength(puffs / 2);
      for (const [, from] of falls) expect(from).toMatchObject({ x: dx, y: 0, maker: 1 });
      return falls.length;
    };
    for (const { states, every } of ENEMY_CARDS[kind].treads!)
      for (const state of states)
        expect([state, steps(state, 1, every), steps(state, 0, every)]).toEqual([state, 4, 0]);
    expect(steps('raise', 1, 16)).toBe(0);
  },
);

it.each(QUEENS)('respira y se tensa como mucho unos píxeles, haga lo que haga %s', (kind) => {
  const enemies = everyone();
  for (const [state, { clip }] of Object.entries(ENEMY_CARDS[kind].clips))
    for (let age = 0; age < 24; age++) {
      scene.time += 1 / TICK_RATE;
      scene.frame++;
      const b = seen(queen({ kind, state, age }));
      enemies.draw({ a: b, b, t: 1, me: 0, x: 0, y: 0 } as unknown as FrameData);
      const bodies = (scene.layers.bodies.children as Sprite[]).filter(({ visible }) => visible);
      // Of the first moment of her climb there is nothing to see yet.
      if (bodies.length === 0) continue;
      const most = Math.max(...bodies.map((s) => Math.abs(s.scale.y - 1) * clips.get(clip)!.height));
      expect([state, most < 12, clips.get(clip)!.height > 60]).toEqual([state, true, true]);
    }
});

describe('la embestida', () => {
  const wide = ENEMY_CARDS[EnemyKind.NestQueen].lanes!.aim!;

  it('el golpe al suelo se avisa hasta donde llega, y los dos mordiscos al corazón también', () => {
    for (const kind of QUEENS) {
      const { rings, threatens, alarms } = ENEMY_CARDS[kind];
      expect([rings?.raise, threatens.raise]).toEqual([QUEEN.slam, QUEEN.slam]);
      expect(alarms).toEqual({ gape: true, gnash: true });
    }
  });

  it('avisa a quien está en su camino, y a nadie más', () => {
    const at = (x: number, y: number): number | undefined =>
      victimOf(queen(), 'aim', seen(queen(), [{ id: 3, x, y, downed: false, absent: false }]))?.id;
    expect([at(0, 0), at(90, wide - 1), at(-80, 1 - wide)]).toEqual([3, 3, 3]);
    expect([at(0, wide + 1), at(100 + wide + 1, 0), at(-101 - wide, 0)]).toEqual([undefined, undefined, undefined]);
    // The nearest of the two, and only while she takes aim.
    const both = [
      { id: 1, x: 60, y: 0 },
      { id: 2, x: -40, y: 0 },
    ];
    expect(victimOf(queen(), 'aim', seen(queen(), both))?.id).toBe(2);
    expect(victimOf(queen(), 'run', seen(queen(), both))).toBeNull();
    expect(laneOf(queen(), 'aim', seen(queen(), [], false))).toBeNull();
  });

  /** The marks of the ground, in that moment of the warning. */
  const marks = (enemies: Enemies, e: EnemyView, rush = true): Sprite[] => {
    scene.time += 0.1;
    scene.frame++;
    const b = seen(e, [], rush);
    enemies.draw({ a: b, b, t: 1, me: 0, x: 0, y: 0 } as unknown as FrameData);
    return (scene.layers.marks.children as Sprite[]).filter(({ visible }) => visible);
  };

  it('dibuja en el suelo todo lo que va a barrer, y se llena justo cuando sale', () => {
    const enemies = everyone();
    const ticks = ENEMIES[EnemyKind.NestQueen].states.aim.ticks ?? 0;
    /** How much of it is full: the widest one after the floor of the lane. */
    const full = (age: number): number => {
      const [floor, done] = marks(enemies, queen({ age }));
      expect(floor.scale.x * 4).toBeCloseTo(200);
      expect(floor.scale.y * 4).toBeCloseTo(wide * 2);
      return (done.scale.x * 4) / 200;
    };
    const all = [0.25, 0.5, 0.75].map((part) => full(Math.round(ticks * part)));
    expect(all[0]).toBeGreaterThan(0.2);
    expect(all[1]).toBeGreaterThan(all[0]);
    expect(all[2]).toBeGreaterThan(all[1]);
    expect(full(ticks)).toBeCloseTo(1);
    // She looks at where she goes.
    expect(enemies.last(EnemyKind.NestQueen, 0, 0).flip).toBe(1);
  });

  it('su camino se borra cuando sale, y sin él no hay nada en el suelo', () => {
    const enemies = everyone();
    expect(marks(enemies, queen({ age: 9 })).length).toBeGreaterThan(5);
    for (let i = 0; i < 5; i++) marks(enemies, queen({ state: 'charge' }), false);
    expect(marks(enemies, queen({ state: 'charge' }), false)).toEqual([]);
    expect(marks(enemies, queen({ age: 3 }), false)).toEqual([]);
  });

  it('mientras no llega ese código, ni su camino ni su final paran el juego', () => {
    const enemies = new Enemies(scene);
    enemies.bosses = new Bosses(scene);
    expect(marks(enemies, queen({ age: 9 }))).toEqual([]);
    enemies.bosses.falls(EnemyKind.LastQueen, 0, 0);
    expect(marks(enemies, queen({ age: 10 }))).toEqual([]);
  });

  it('lo que salta al romperse el vestido, o al clavarse, salta una vez, y no para quien llega más tarde', () => {
    const bursts = (enemies: Enemies, state: string, ages: number[]): number => {
      done = [];
      for (const age of ages) marks(enemies, queen({ state, age }), false);
      return done.filter((what) => what === 'flash').length;
    };
    const enemies = everyone(),
      { at } = ENEMY_CARDS[EnemyKind.NestQueen].moments!.shed!;
    expect(bursts(enemies, 'walk', [0, 1])).toBe(0);
    expect(bursts(enemies, 'shed', [at - 2, at - 1])).toBe(0);
    expect(bursts(enemies, 'shed', [at, at + 1, at + 2])).toBe(1);
    expect(bursts(enemies, 'run', [0])).toBe(0);
    expect(bursts(enemies, 'stuck', [0, 1, 2])).toBe(1);
    expect(bursts(everyone(), 'shed', [at + 4, at + 5])).toBe(0);
  });
});

describe('el falso amanecer', () => {
  const last = { stretch: STRETCHES - 1, distance: BEAST.journey, night: true };
  function see(change: object, act?: (w: World) => void): Snapshot {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    Object.assign(w, last, change);
    act?.(w);
    return decodeSnapshot(encodeSnapshot(w));
  }
  const night = { leg: Leg.LastNight, clock: NIGHT_TICKS - 1 },
    where = { stretch: STRETCHES - 1, since: 9 };

  it('sale el sol como si se hubiera ganado, y se apaga antes de que ella suba', () => {
    const way = new Way();
    const live = (leg: Leg, seconds: number): number => {
      const now = see({ leg });
      for (let i = 0; i < seconds * TICK_RATE; i++) way.step({ a: now, b: now, t: 1 }, now, 1 / TICK_RATE);
      return way.lit;
    };
    expect(live(Leg.LastNight, 1)).toBe(0);
    expect(live(Leg.Return, 1)).toBeCloseTo(1, 1);
    expect(way.shut).toBe(0);
    expect(live(Leg.Return, FALSE_DAWN.until - 0.9)).toBeCloseTo(FALSE_DAWN.until, 1);
    expect(way.shut).toBeGreaterThan(0);
    expect(live(Leg.Return, FALSE_DAWN.goes)).toBe(0);
    expect(way.shut).toBe(1);
    expect(FALSE_DAWN.until + FALSE_DAWN.goes).toBeLessThan(LAST_NIGHT.returns / TICK_RATE);
    // Whoever comes in later finds it as it is.
    const late = new Way(),
      now = see({ leg: Leg.Return });
    late.step({ a: now, b: now, t: 1, anew: true, stretch: 2 }, now, 1);
    late.step({ a: now, b: now, t: 1 }, now, 1);
    expect([late.lit, late.shut]).toEqual([0, 0]);
  });

  it('se dice que amanece, después que algo ha tapado el sol, y por último, quién', () => {
    const news = passing(see(night), see({ leg: Leg.Return, clock: 0 }), where).filter((one) => one.news);
    expect(news.map((one) => [one.act.sound, one.act.after, one.news])).toEqual([
      ['passOpens', undefined, PASS_NEWS.dawns],
      ['sunShuts', sec(FALSE_DAWN.until), PASS_NEWS.shut],
    ]);
    const before = see({ leg: Leg.Return, clock: LAST_NIGHT.returns - 1 });
    const comes = see({ leg: Leg.Return, clock: LAST_NIGHT.returns }, (w) => {
      w.emit(Ev.Assault, 300, 0, EnemyKind.LastQueen);
      w.spawnEnemy(EnemyKind.LastQueen, 300, 0);
    });
    const { words } = ENEMY_CARDS[EnemyKind.LastQueen];
    expect(passing(before, comes, where).flatMap((one) => (one.news ? [one.news] : []))).toEqual([words!.comes]);
    // When she only goes to the other side it is said where from.
    const back = passing(comes, comes, where).flatMap((one) => (one.news ? [one.news[0]] : []));
    expect(back).toEqual(['¡Vuelve la Reina por la derecha!']);
  });

  it('el bosque sale del corazón, y cada bancal vacío brota cuando le llega', () => {
    const before = see({ ...night }, (w) => {
      Object.assign(w.plots[0], { stage: Stage.Ripe, crop: Crop.Corn });
      Object.assign(w.plots[1], { stage: Stage.Growing, crop: Crop.Chili });
    });
    const after = see({ leg: Leg.Return, clock: 0 }, (w) => {
      for (const plot of w.plots) Object.assign(plot, { stage: Stage.Growing, crop: Crop.Chili });
      w.plots[0].stage = Stage.Ripe;
    });
    const heard = passing(before, after, where).filter(({ act }) => act.sound === 'plant');
    // What was already growing does not sprout again.
    expect(heard).toHaveLength(after.plots.length - 2);
    const waits = heard.toSorted((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)).map(({ act }) => act.after!);
    expect(waits).toEqual(waits.toSorted((a, b) => a - b));
    expect(new Set(waits).size).toBeGreaterThan(2);
    // All of it with the light on, and before she comes.
    expect(waits[0]).toBeGreaterThanOrEqual(FOREST.from);
    expect(waits.at(-1)! + FOREST.sprouts).toBeLessThan(sec(FALSE_DAWN.until));
    expect(passing(after, after, where).filter(({ act }) => act.sound === 'plant')).toEqual([]);
  });

  it('esa luz quema a quien queda', () => {
    const burnt = (clock: number): boolean => {
      const dies = see({ leg: Leg.Return, clock }, (w) => w.emit(Ev.Kill, 10, 10, EnemyKind.Tick));
      return passing(see({ leg: Leg.Return, clock }), dies, where).some(({ act }) => act === pass.sunned);
    };
    expect([burnt(sec(2)), burnt(sec(20))]).toEqual([true, false]);
  });
});

describe('cuando se rehace', () => {
  const WARNS = ENEMIES[EnemyKind.NestQueen].states.mend.ticks!,
    PART = ENEMY_CARDS[EnemyKind.NestQueen].regains!.mend!;
  /** Where her health ends and how much longer it says that it is about to be, as parts of all of it, if it says so. */
  function told(enemies: Enemies, more: Partial<EnemyView>): { from: number; more: number } | null {
    scene.time += 0.03;
    scene.frame++;
    const b = seen(queen({ x: 0, ...more }), [], false);
    enemies.draw({ a: b, b, t: 1, me: 0, x: 0, y: 0 } as unknown as FrameData);
    const [frame, health, coming] = (scene.layers.fx.children as Sprite[]).filter(({ visible }) => visible);
    if (!coming) return null;
    const whole = frame.scale.x * 4 - 2;
    return { from: (coming.x - health.x) / whole, more: (coming.scale.x * 4) / whole };
  }

  it('su barra enseña lo que va a recuperar antes de recuperarlo, cada vez más hasta que está todo', () => {
    const enemies = everyone();
    const all = [0.1, 0.4, 0.95].map((part) => told(enemies, { state: 'mend', hp: 0.5, age: WARNS * part })!);
    for (const { from } of all) expect(from).toBeCloseTo(0.5);
    expect(all[1].more).toBeGreaterThan(all[0].more);
    expect(all[2].more).toBeCloseTo(PART);
    // There is no more than all of it.
    expect(told(enemies, { state: 'mend', hp: 0.9, age: WARNS - 1 })!.more).toBeCloseTo(0.1);
  });

  it('si alguien la corta, deja de enseñarlo', () => {
    const enemies = everyone();
    expect(told(enemies, { state: 'mend', hp: 0.5, age: 30 })).not.toBeNull();
    for (const state of ['torn', 'walk']) expect(told(enemies, { state, hp: 0.5 })).toBeNull();
  });

  it('llama antes de recuperarlo, y lo que se le arranca salta con el golpe', () => {
    const { mend, torn } = ENEMY_CARDS[EnemyKind.NestQueen].moments!;
    expect(mend!.at).toBeLessThan(WARNS);
    expect(torn!.at).toBe(0);
  });

  it('se dice cómo evitarlo, y a tiempo', () => {
    const { words } = ENEMY_CARDS[EnemyKind.NestQueen];
    expect(words!.tips.mend).toBe('Se rehace si nadie la ataca');
    expect(words!.now).toEqual({ mend: true });
  });
});

describe('los dibujos de los jefes', () => {
  const drawingsOf = (kind: BossKind) => OF_EACH_BOSS[kind].drawings;
  /** What is let go along a journey in which all of them had arrived. */
  function journey() {
    const sources = new Map(PACKS.map((name) => [name as PackName, { name } as unknown as TextureSource]));
    const dropped: string[] = [],
      forgotten: string[] = [];
    const behind = new Behind({
      sources,
      drop: (gone) => void dropped.push((gone as unknown as { name: string }).name),
      forget: (name) => void forgotten.push(name),
    });
    let time = 0;
    const walk = (stretch: number, biome: BiomeId, seconds = LINGERS + 2): string[] => {
      dropped.length = forgotten.length = 0;
      for (let i = 0; i < seconds; i++) behind.step(time++, { stretch, biome });
      expect(forgotten).toEqual(dropped);
      expect(dropped.filter((name) => sources.has(name as PackName))).toEqual([]);
      return [...dropped];
    };
    return { walk, sources };
  }

  it('los del que se queda atrás se sueltan, cuando ya no puede estar en la pantalla', () => {
    const { walk, sources } = journey();
    const has = (...names: PackName[]): boolean => names.every((name) => sources.has(name));
    // Whoever has them all from the start, as the tools do: only what is of the bosses of other places goes.
    expect(walk(0, Biome.Forest)).toEqual(
      [EnemyKind.EmberColossus, EnemyKind.WhiteHunger, EnemyKind.LastQueen].flatMap(drawingsOf),
    );
    expect(has('day', 'pass', 'boss', 'turns', 'freed')).toBe(true);
    expect(walk(1, Biome.Volcano, LINGERS - 1)).toEqual([]);
    // They have arrived on the way.
    for (const name of drawingsOf(EnemyKind.EmberColossus)) sources.set(name, { name } as unknown as TextureSource);
    expect(walk(1, Biome.Volcano)).toEqual(['boss', 'turns', 'freed']);
    expect(has('ember', 'molten')).toBe(true);
    // Again, for another journey.
    sources.set('boss', { name: 'boss' } as unknown as TextureSource);
    expect(walk(0, Biome.Forest)).toEqual(['ember', 'molten']);
    expect(has('boss')).toBe(true);
  });

  it('los de la que vuelve siguen en la última etapa, sea en el bioma que sea', () => {
    for (const biome of Object.values(Biome)) {
      const { walk, sources } = journey();
      const gone = walk(STRETCHES - 1, biome);
      for (const name of drawingsOf(EnemyKind.LastQueen)) expect(sources.has(name)).toBe(true);
      expect(gone).toContain('boss');
    }
  });
});

it('solo la última, al caer, hace florecer el caparazón entero', () => {
  const flashes = (kind: EnemyKind): number => {
    const { bosses } = everyone();
    done = [];
    bosses!.falls(kind, 0, 0);
    for (let i = 0; i < 90; i++) {
      scene.time += 1 / 30;
      bosses!.step();
    }
    return done.filter((what) => what === 'flash').length;
  };
  expect(QUEENS.map(flashes)).toEqual([0, 1]);
});
