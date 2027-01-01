import { Sprite, Texture, TextureSource } from 'pixi.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ARENA_RX,
  ARENA_RY,
  BEAST,
  ENEMIES,
  USUAL_SEEDS,
  EnemyKind,
  Ev,
  LAST_REIGN,
  Leg,
  NIGHT_TICKS,
  Phase,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type GameEvent,
  type Snapshot,
} from '@ce/shared';
import type { ClipArt } from '../src/art/atlas.ts';
import { lengthOf, timelineOf } from '../src/art/timeline.ts';
import { clockText } from '../src/alerts.ts';
import { bossTip } from '../src/facing.ts';
import { changesBetween as changesOf, type Change } from '../src/changes.ts';
import { CRAGS, CARVED, GATE, SUNRISE } from '../src/entities/gate.ts';
import { skyOf } from '../src/entities/pass.ts';
import { PASS_NEWS, assaultText, climbers, pass, passedBetween } from '../src/entities/passing.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';
import { RESTS } from '../src/entities/resting.ts';
import { LAST_SKY } from '../src/entities/sky.ts';
import type { Fx } from '../src/render/fx.ts';
import type { Scene } from '../src/render/layers.ts';
import { Layers } from '../src/render/layers.ts';
import type { Light } from '../src/render/lights.ts';
import { passing } from '../src/passing.ts';
import { Pass } from '../src/render/pass.ts';
import { packedClips } from './packed.ts';
import { table } from './table.ts';

/** With what the part of the pass adds to it, as in a game in which it has arrived. */
const changesBetween = (a: Snapshot, b: Snapshot, where?: { stretch: number }): Change[] => [
  ...changesOf(a, b),
  ...passing(a, b, where),
];

const see = (change: object = {}, prepare: (w: World) => void = () => {}): Snapshot => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  Object.assign(w, change);
  prepare(w);
  return decodeSnapshot(encodeSnapshot(w));
};
const at = (part: number, leg: Leg = Leg.Road): object => ({ distance: BEAST.journey * part, leg });
const front = (x: number, y: number): GameEvent => ({ type: Ev.Assault, x, y, a: EnemyKind.Tick, target: 0 });
const newsOf = (all: Change[]): unknown[] => all.flatMap(({ news }) => (news ? [news[0]] : []));

describe('el paso', () => {
  it('se anuncia una vez al acercarse, al llegar y cuando cae la última noche', () => {
    const legs = [at(0.84), at(0.86), at(0.9), at(1, Leg.Pass), at(1, Leg.Pass)].map((s) => see(s));
    legs.push(see({ ...at(1, Leg.LastNight), night: true }));
    legs.push(see({ ...at(1, Leg.LastNight), night: true }));
    const said = legs.slice(1).map((b, i) => passedBetween(legs[i], b)?.act ?? null);
    expect(said).toEqual([pass.near, null, pass.arrive, null, pass.lastNight, null]);
  });

  it('con un jefe, lo que se dice al caer la última noche es quién viene', () => {
    const before = see(at(1, Leg.Pass));
    const last = { ...at(1, Leg.LastNight), night: true };
    expect(newsOf(changesBetween(before, see(last)))).toEqual([PASS_NEWS.lastNight[0]]);
    const comes = see(last, (w) => void w.spawnEnemy(EnemyKind.NestQueen, 0, 0));
    expect(newsOf(changesBetween(before, comes))).toEqual([ENEMY_CARDS[EnemyKind.NestQueen].words!.comes[0]]);
  });

  it('de lo que hace un jefe se explica lo que se puede aprovechar, mientras se juega', () => {
    const doing = (state: string): Snapshot =>
      see({ ...at(1, Leg.LastNight), night: true }, (w) => {
        w.spawnEnemy(EnemyKind.NestQueen, 0, 0)!.state = state;
      });
    expect(bossTip(doing('eat'), USUAL_SEEDS)).toBe(ENEMY_CARDS[EnemyKind.NestQueen].words!.tips.eat);
    expect(bossTip(doing('swallow'), USUAL_SEEDS)).toMatch(/recuperado vida/);
    expect(bossTip(doing('walk'), USUAL_SEEDS)).toBeNull();
    expect(bossTip({ ...doing('eat'), phase: Phase.Lost }, USUAL_SEEDS)).toBeNull();
    expect(bossTip(see(at(0.5)), USUAL_SEEDS)).toBeNull();
  });

  it('a quien llega de noche le dice que después queda otra', () => {
    const [road, there] = [at(0.99), at(1, Leg.Pass)].map((s) => see({ ...s, night: true }));
    expect(passedBetween(road, there)?.news).toBe(PASS_NEWS.byNight);
    expect(passedBetween(see(at(0.99)), see(at(1, Leg.Pass)))?.news).toBe(PASS_NEWS.byDay);
  });

  it('nadie que entra o vuelve con todo empezado oye que acaba de llegar', () => {
    const there = see(at(1, Leg.Pass));
    expect(passedBetween(there, there)).toBeNull();
    // Neither does a game that starts again.
    const lost = see({ ...at(1, Leg.LastNight), night: true, phase: Phase.Lost });
    expect(newsOf(changesBetween(lost, see(at(0))))).toEqual([]);
  });

  it('una vez perdida la partida ya no se dice nada, ni del paso ni de quien iba a venir', () => {
    const last = { ...at(1, Leg.LastNight), night: true };
    const lost = { ...last, phase: Phase.Lost };
    expect(newsOf(passing(see(at(1, Leg.Pass)), see(lost)))).toEqual([]);
    const coming = see(lost, (w) => void w.events.push(front(ARENA_RX, 0)));
    expect(newsOf(passing(see(lost), coming))).toEqual([]);
  });

  it('quién viene solo se dice al caer la última noche, y solo el amanecer espera a que caiga', () => {
    const there = see(at(1, Leg.Pass), (w) => {
      w.spawnEnemy(EnemyKind.NestQueen, 0, 0);
      w.emit(Ev.Kill, 0, 0, EnemyKind.EmberColossus);
    });
    expect(passing(see(at(0.99)), there).map(({ news }) => news)).toEqual([PASS_NEWS.byDay]);
  });

  it('al amanecer se abre y el viaje sigue; solo en la última etapa aguantar es ganar', () => {
    const night = see({ ...at(1, Leg.LastNight), night: true });
    const goes = see(at(0, Leg.Descent)),
      rests = see(at(0, Leg.Village));
    expect(passedBetween(night, goes)).toEqual({ act: pass.opens, news: PASS_NEWS.opens });
    expect(passedBetween(goes, rests)).toEqual({ act: pass.liesDown, news: PASS_NEWS.village });
    expect(passedBetween(rests, see(at(0)))).toBeNull();
    // It is said, and the ground shakes, when its weight falls.
    expect(pass.liesDown.after / TICK_RATE / RESTS.seconds).toBeCloseTo(0.8, 1);
    const dust: number[] = [];
    pass.liesDown.show({ jolt() {}, puff: (_x: number, y: number) => void dust.push(y) } as unknown as Fx);
    // On the side of the shell that is seen to touch the ground.
    expect(Math.min(...dust)).toBeGreaterThan(0);
    for (const s of [rests, goes]) expect(skyOf(s, LAST_SKY)).toBeNull();
    const falls = [0, 1, 2].map((stretch) => newsOf(changesBetween(see(at(1, Leg.Pass)), night, { stretch })));
    expect(falls).toEqual([[PASS_NEWS.lastNight[0]], [PASS_NEWS.lastNight[0]], [PASS_NEWS.lastOfAll[0]]]);
  });
});

describe('las oleadas de la última noche', () => {
  it('dice por dónde vienen, y por todas partes cuando no hay un lado que mirar', () => {
    const [right, left, up, down] = [front(ARENA_RX, 0), front(-ARENA_RX, 0), front(0, -ARENA_RY), front(0, ARENA_RY)];
    expect(assaultText([right])).toBe('¡Vienen por la derecha!');
    expect(assaultText([left, down])).toBe('¡Vienen por la izquierda y por abajo!');
    // Twice from the same side is one side.
    expect(assaultText([up, up])).toBe('¡Vienen por arriba!');
    expect(assaultText([up, down, left, right, up, down])).toBe('¡Vienen por todas partes!');
  });

  it('con el Rescoldo en el campo se las ve trepar, pero no se escribe encima de él', () => {
    const said = (kind: EnemyKind): unknown[] => {
      const boss = (w: World): void => void w.spawnEnemy(kind, 0, 0);
      const before = see({ ...at(1, Leg.LastNight), night: true }, boss);
      const coming = see({ ...at(1, Leg.LastNight), night: true }, (w) => {
        boss(w);
        w.events.push(front(ARENA_RX, 0));
      });
      return newsOf(changesBetween(before, coming));
    };
    expect(said(EnemyKind.EmberColossus)).not.toContain('¡Vienen por la derecha!');
    expect(said(EnemyKind.NestQueen)).toContain('¡Vienen por la derecha!');
  });

  it('en los bordes se dice por dónde vienen, también con el Rescoldo, y quién vuelve', () => {
    const fronts = (kind: EnemyKind, by: EnemyKind): unknown[] => {
      const boss = (w: World): void => void w.spawnEnemy(kind, 0, 0);
      const night = { ...at(1, Leg.LastNight), night: true };
      const coming = see(night, (w) => {
        boss(w);
        w.events.push({ ...front(ARENA_RX, 0), a: by }, { ...front(0, -ARENA_RY), a: by });
      });
      return changesBetween(see(night, boss), coming).flatMap((one) => one.fronts ?? []);
    };
    expect(fronts(EnemyKind.EmberColossus, EnemyKind.Tick)).toEqual([
      { x: ARENA_RX, y: 0, side: 'right' },
      { x: 0, y: -ARENA_RY, side: 'up' },
    ]);
    expect(fronts(EnemyKind.NestQueen, EnemyKind.NestQueen)).toEqual([
      { x: ARENA_RX, y: 0, side: 'right', boss: EnemyKind.NestQueen },
    ]);
    // The first time that one comes it is said in the middle, and only there.
    const night = { ...at(1, Leg.LastNight), night: true };
    const arrives = see(night, (w) => {
      w.spawnEnemy(EnemyKind.NestQueen, 0, 0);
      w.events.push({ ...front(ARENA_RX, 0), a: EnemyKind.NestQueen });
    });
    const changes = changesBetween(see(night), arrives);
    expect(newsOf(changes)).toContain('No amanece hasta que caiga');
    expect(changes.flatMap((one) => one.fronts ?? [])).toEqual([]);
  });

  it('el amanecer se dice cuando el jefe que tapa los avisos ya ha caído, y la luz no lo espera', () => {
    const dawn = (kind: EnemyKind, sooner: boolean): object[] => {
      const dies = (w: World): void => w.emit(Ev.Kill, 0, 0, kind);
      const night = see({ ...at(1, Leg.LastNight), night: true }, sooner ? dies : undefined);
      const all = changesBetween(night, see(at(0, Leg.Descent), sooner ? undefined : dies));
      return all
        .filter(({ act, news }) => act === pass.opens || news)
        .map(({ act: { after, sound }, news }) => ({ after, sound, news }));
    };
    const [text, seconds, word] = PASS_NEWS.opens;
    // The fire can kill it just before the night ends.
    for (const sooner of [true, false]) {
      // The Queen does not die, and it is said with the dawn, once she has been seen to go.
      const { ends } = ENEMY_CARDS[EnemyKind.NestQueen].words!;
      expect(ends).toContain('huye');
      for (const [boss, falls, said] of [
        [EnemyKind.EmberColossus, 1.5, text],
        // Its antlers blossom last.
        [EnemyKind.WhiteHunger, 2.8, text],
        [EnemyKind.NestQueen, 2.2, ends],
      ] as const)
        expect(dawn(boss, sooner)).toEqual([
          // It takes away what the new day says, and nobody says anything else while it falls.
          { sound: 'passOpens', news: ['', falls] },
          // It stops being said when it always did: what comes after it is written there.
          { after: sec(falls), sound: 'silent', news: [said, seconds - falls, word] },
        ]);
      // Nobody has fallen who has anything to say.
      expect(dawn(EnemyKind.Tick, sooner)).toEqual([{ sound: 'passOpens', news: PASS_NEWS.opens }]);
    }
  });

  it('se las ve trepar a lo largo del borde, y se dice una sola vez', () => {
    for (const { x, y } of climbers(front(0, ARENA_RY)))
      expect((x / ARENA_RX) ** 2 + (y / ARENA_RY) ** 2).toBeCloseTo(1);
    const calm = see({ ...at(1, Leg.LastNight), night: true });
    const coming = see({ ...at(1, Leg.LastNight), night: true }, (w) =>
      w.events.push(front(ARENA_RX, 0), front(-ARENA_RX, 0)),
    );
    const all = changesBetween(calm, coming);
    expect(newsOf(all)).toEqual(['¡Vienen por la derecha y por la izquierda!']);
    expect(all.filter(({ act }) => act.clip === 'pass.horde')).toHaveLength(10);
  });
});

it('dice por dónde vuelve a subir la Reina, y se la ve en ese borde, aunque vengan otros a la vez', () => {
  const night = { ...at(1, Leg.LastNight), night: true };
  const back = { ...front(-ARENA_RX, 0), a: EnemyKind.NestQueen };
  const hidden = (...events: GameEvent[]): Change[] =>
    changesBetween(
      see(night, (w) => void w.spawnEnemy(EnemyKind.NestQueen, 0, 0)),
      see(night, (w) => {
        w.spawnEnemy(EnemyKind.NestQueen, 0, 0);
        w.events.push(...events);
      }),
    );
  const alone = hidden(back);
  expect(newsOf(alone)).toEqual(['¡Vuelve la Reina por la izquierda!']);
  // The ground opens where she will come up, and nobody else climbs there.
  expect(alone.filter(({ act }) => act.clip !== null).map(({ act, x, y }) => [act.clip, x, y])).toEqual([
    ['nest-queen.back', -ARENA_RX, ENEMY_CARDS[EnemyKind.NestQueen].feet],
  ]);
  const { states } = ENEMIES[EnemyKind.NestQueen];
  const ends = lengthOf(packedClips(new TextureSource()).get('nest-queen.back')!.timeline);
  expect(ends).toBeGreaterThanOrEqual(states.dive.ticks!);
  expect(ends).toBeLessThan(states.dive.ticks! + 6);
  expect(newsOf(hidden(back, front(0, ARENA_RY)))).toEqual([
    '¡Vienen por abajo!',
    '¡Vuelve la Reina por la izquierda!',
  ]);
});

it('cuando la noche debería acabar y la Reina sigue en pie, se dice una vez que se enfurece', () => {
  const at45 = (clock: number, boss = true): Snapshot =>
    see({ ...at(1, Leg.LastNight), night: true, clock }, (w) => boss && void w.spawnEnemy(EnemyKind.NestQueen, 0, 0));
  const [before, after] = [at45(NIGHT_TICKS - 30), at45(NIGHT_TICKS)];
  expect(newsOf(changesBetween(before, after))).toEqual([ENEMY_CARDS[EnemyKind.NestQueen].words!.rages[0]]);
  expect(newsOf(changesBetween(after, after))).toEqual([]);
  expect(newsOf(changesBetween(at45(NIGHT_TICKS - 30, false), at45(NIGHT_TICKS, false)))).toEqual([]);
});

it('cuando la que vuelve pierde la paciencia ruge, y desde entonces lo dice el reloj', () => {
  const at = (overtime: number): Snapshot =>
    see(
      { leg: Leg.Return, stretch: 2, night: true, clock: NIGHT_TICKS, overtime },
      (w) => void w.spawnEnemy(EnemyKind.LastQueen, 60, 0),
    );
  const [before, after] = [at(LAST_REIGN.patience - 1), at(LAST_REIGN.patience)];
  const { rages, roars } = ENEMY_CARDS[EnemyKind.LastQueen].words!;
  expect(passing(before, after)).toEqual([{ act: roars, x: 60, y: 0, a: 0, news: rages }]);
  expect(passing(after, after)).toEqual([]);
  const text = (s: Snapshot): string => clockText(s, Math.ceil(((1 - s.clock) * NIGHT_TICKS) / TICK_RATE), true);
  expect(text(before)).toBe('Última noche · amanece cuando caiga la Reina');
  expect(text(after)).toBe('Última noche · ¡la Reina muerde cada vez más fuerte!');
});

describe('el amanecer con el que se gana', () => {
  it('cada enemigo al que llega la luz la nota, y solo entonces', () => {
    const kill = (w: World): void => void w.events.push({ type: Ev.Kill, x: 50, y: 20, a: EnemyKind.Tick, target: 0 });
    const night = { ...at(1, Leg.LastNight), night: true };
    const sunned = (phase: number): Change[] =>
      changesBetween(see({ ...night, phase }), see({ ...night, phase }, kill)).filter(({ act }) => act === pass.sunned);
    expect(sunned(Phase.Playing)).toEqual([]);
    expect(sunned(Phase.Won)).toMatchObject([{ x: 50, y: 20 }]);
    // Also when the journey goes on, while the light comes in and the beast goes down to the village.
    const killed = (leg: Leg, clock: number): number =>
      changesBetween(see({ leg, clock }), see({ leg, clock }, kill)).filter(({ act }) => act === pass.sunned).length;
    expect([killed(Leg.Descent, 30), killed(Leg.Descent, sec(10)), killed(Leg.Road, 30)]).toEqual([1, 0, 0]);
    // Only them: whatever else happens at that time is not the light.
    const slam = (w: World): void => void w.events.push({ type: Ev.Slam, x: 50, y: 20, a: 0, target: 0 });
    const won = { ...night, phase: Phase.Won };
    expect(changesBetween(see(won), see(won, slam)).map(({ act }) => act)).not.toContain(pass.sunned);
  });

  it('al caer la última noche caen piedras de las rocas que hay junto al caparazón, y una sola vez', () => {
    const stones: number[] = [];
    const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
    const scene = {
      assets: { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name)! },
      lights: { add() {} },
      layers: new Layers(),
      fx: { puff: (x: number) => void stones.push(x) },
      time: 0,
    } as unknown as Scene;
    const land = new Pass(scene, scene.layers.land, false);
    const [before, night] = [Leg.Pass, Leg.LastNight].map((leg) => see({ ...at(1, leg), night: true }));
    // Whoever comes back in the middle of it does not see it start.
    land.draw(0.1, night, 0, 0);
    land.draw(0.1, null, 0, 0);
    land.draw(0.1, night, 0, 0);
    expect(stones).toEqual([]);
    for (const now of [before, night, night]) land.draw(0.1, now, 0, 0);
    const near = CRAGS.map(([x]) => x).filter((x) => Math.abs(x) < ARENA_RX + 120);
    expect(near.length).toBeGreaterThan(0);
    expect(stones).toEqual(near);
  });

  it('las rocas esperan a sus dibujos, que pueden no llegar, y aparecen solas cuando llegan', () => {
    const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
    const missing: ClipArt = { timeline: timelineOf({ ticks: [0], loop: false, impact: null }), layers: {}, height: 0 };
    let here = false;
    const scene = {
      assets: { sprite: () => Texture.EMPTY, clip: (name: string) => (here ? clips.get(name)! : missing) },
      lights: { add() {} },
      layers: new Layers(),
      fx: { puff() {} },
      time: 0,
    } as unknown as Scene;
    const { land } = scene.layers;
    const place = new Pass(scene, land, false);
    const now = see({ ...at(1, Leg.LastNight), night: true });
    /** As many as their pictures are seen: the others have none. */
    const rocks = (): number => {
      place.draw(0.1, now, 0, 0);
      const seen = land.children.filter((s): s is Sprite => s instanceof Sprite && s.visible);
      for (const { texture } of seen) expect(texture).not.toBe(Texture.EMPTY);
      return seen.length;
    };
    expect([rocks(), rocks()]).toEqual([0, 0]);
    here = true;
    expect(rocks()).toBeGreaterThan(5);
  });

  it.each([false, true])('el sol sale y se va, y los de la puerta se quedan (menos movimiento: %s)', (calm) => {
    let lit: { x: number; light: Light; part: number }[] = [],
      petals = 0;
    const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
    const scene = {
      assets: { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name)! },
      lights: {
        add: (x: number, _: number, light: Light, __ = 1, part = 1) => void lit.push({ x, light: { ...light }, part }),
      },
      layers: new Layers(),
      fx: { add: () => (petals += 1) },
      time: 0,
    } as unknown as Scene;
    const land = new Pass(scene, scene.layers.land, calm);
    const night = { ...at(1, Leg.LastNight), night: true };
    const won = see({ ...night, phase: Phase.Won });
    let light = 0;
    /** How far that of the sky reaches after some more time. */
    const reach = (seconds: number): number => {
      lit = [];
      light += seconds;
      land.draw(seconds, won, 0, light);
      return Math.max(0, ...lit.filter(({ light }) => light.color === SUNRISE.light.color).map((l) => l.light.radius));
    };
    land.draw(1, see(night), 0, 0);
    expect(reach(SUNRISE.from / 2)).toBe(0);
    expect(lit).toEqual([]);
    const brightness = (): number => lit.find(({ light }) => light.color === SUNRISE.light.color)!.part;
    const early = reach(SUNRISE.from),
      dim = brightness(),
      late = reach(1);
    expect(early).toBeGreaterThanOrEqual(SUNRISE.radius[0]);
    // It sweeps the shell, or it is all there from the start and only gets brighter.
    // What it has had time for: in one place, it gets brighter three times more slowly.
    const been = SUNRISE.from / 2 / SUNRISE.lasts;
    expect(dim).toBeCloseTo(calm ? been : Math.min(1, been * 3));
    expect(brightness()).toBeGreaterThan(dim);
    expect(late > early).toBe(!calm);
    expect(late).toBeGreaterThanOrEqual(early);
    expect(petals > 0).toBe(!calm);
    expect(reach(SUNRISE.fades[0] + SUNRISE.fades[1])).toBe(0);
    // One on each side of the way out.
    expect(lit.map(({ x }) => x)).toEqual(GATE.map(([x]) => x));
    // The shell goes over them when the beast walks between them.
    lit = [];
    land.draw(1, won, -300, light);
    expect(lit.filter(({ light }) => light.color === CARVED.color)).toEqual([]);
    // Far behind, nobody sees them.
    lit = [];
    land.draw(1, won, -2000, light);
    expect(lit.filter(({ light }) => light.color === CARVED.color)).toEqual([]);
  });

  it('la última noche tiene su cielo, y al ganar se va en oro', () => {
    expect(skyOf(null, LAST_SKY)).toBeNull();
    expect(skyOf({ phase: Phase.Playing, leg: Leg.Pass }, LAST_SKY)).toBeNull();
    expect(skyOf({ phase: Phase.Playing, leg: Leg.LastNight }, LAST_SKY)).toBe(LAST_SKY.falls);
    expect(skyOf({ phase: Phase.Lost, leg: Leg.LastNight }, LAST_SKY)).toBe(LAST_SKY.falls);
    expect(skyOf({ phase: Phase.Won, leg: Leg.LastNight }, LAST_SKY)).toBe(LAST_SKY.ends);
    // The day after, while the light comes in through the pass.
    expect(skyOf({ phase: Phase.Playing, leg: Leg.Road }, LAST_SKY, true)).toBe(LAST_SKY.ends);
    // The night does not change of colour in the middle.
    for (const { last } of Object.values(BIOME_CARDS)) expect(last.ends.night).toBe(last.falls.night);
  });
});

afterEach(() => void vi.unstubAllGlobals());

it('con la travesía ya ganada, lo que la pantalla enseña con retraso no tapa cómo acaba', () => {
  vi.stubGlobal('document', { hidden: false });
  const { host, game, banners, deliver } = table();
  deliver(10);
  const said = banners.length;
  // The night that wins the game is so short that the screen has not got to its beginning.
  Object.assign(host.world, {
    leg: Leg.Return,
    distance: BEAST.journey,
    night: true,
    clock: NIGHT_TICKS - 2,
    stretch: 2,
  });
  deliver(4);
  expect(game.latest!.phase).toBe(Phase.Won);
  deliver(20);
  expect(banners.slice(said)).toEqual([]);
});
