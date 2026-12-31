import { describe, expect, it } from 'vitest';
import {
  BEAST,
  DAY_TICKS,
  Difficulty,
  EnemyKind,
  Ev,
  GameHost,
  LAST_NIGHT,
  Leg,
  MAX_ENEMIES,
  NESTS,
  NIGHT_TICKS,
  Nest,
  PARASITES,
  Phase,
  STRETCHES,
  World,
  decodeSnapshot,
  nightBudget,
  sec,
  type Enemy,
  type GameEvent,
} from '../src/index.ts';

const { assaults, warns, lasts, until, clear } = LAST_NIGHT;

function playing(players = 1, seed = 7, difficulty: Difficulty = Difficulty.Normal): World {
  const w = new World(seed);
  w.difficulty = difficulty;
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  return w;
}

/** A tick of a game that nobody loses and to which no Queen comes (see queen.test.ts), and what happened in it. */
function live(w: World): GameEvent[] {
  Object.assign(w, { beastHp: 200, food: 50 });
  for (const p of w.players.values()) Object.assign(p, { hp: 100, downed: false });
  w.events.length = 0;
  w.step();
  w.enemies = w.enemies.filter(({ kind }) => kind !== EnemyKind.NestQueen && kind !== EnemyKind.LastQueen);
  return [...w.events];
}

/** One step before the beast is at the pass. */
const nearly = { distance: BEAST.journey - 0.01, enemies: [] };
/** Waiting at the pass, the step before night falls. */
const waiting = { leg: Leg.Pass, distance: BEAST.journey, clock: DAY_TICKS - 1, enemies: [] };

/** The one that ends the journey. */
const last = { stretch: STRETCHES - 1 };

/** Ticks until the end, at most those of two days and two nights. */
function toTheEnd(w: World): number {
  let ticks = 0;
  while (w.phase === Phase.Playing && ticks < 2 * (DAY_TICKS + NIGHT_TICKS)) {
    live(w);
    ticks++;
  }
  return ticks;
}

const comers = (w: World): Enemy[] => w.enemies.filter(({ kind }) => kind !== Nest.Nest);

describe('al llegar al paso', () => {
  it('la bestia se para y no se gana: la noche que cae después es la última, y al final del viaje su amanecer es falso', () => {
    const w = playing();
    Object.assign(w, nearly, last, { clock: sec(20), food: 90, haste: sec(3) });
    expect(w.leg).toBe(Leg.Road);
    live(w);
    expect(w).toMatchObject({ leg: Leg.Pass, distance: BEAST.journey, phase: Phase.Playing });
    expect(w.walkSpeed()).toBe(0);
    while (!w.night) live(w);
    expect(w).toMatchObject({ leg: Leg.LastNight, distance: BEAST.journey, phase: Phase.Playing });
    const { day } = w;
    for (let i = 1; i < NIGHT_TICKS; i++) live(w);
    expect(w.phase).toBe(Phase.Playing);
    live(w);
    expect(w).toMatchObject({ leg: Leg.Return, phase: Phase.Playing, night: true, clock: 0, day });
  });

  it('nunca se gana sin una noche entera allí y otra con la Reina, llegue cuando llegue', () => {
    const cases = [
      // By day, by night, and in the tick when each one ends.
      { night: false, clock: 0 },
      { night: false, clock: DAY_TICKS - 2 },
      { night: false, clock: DAY_TICKS - 1 },
      { night: true, clock: 0 },
      { night: true, clock: NIGHT_TICKS - 2 },
      { night: true, clock: NIGHT_TICKS - 1 },
    ];
    const waited = cases.map((when) => {
      const w = playing();
      Object.assign(w, nearly, last, when);
      const ticks = toTheEnd(w);
      expect(w.phase).toBe(Phase.Won);
      return ticks;
    });
    const whole = DAY_TICKS + NIGHT_TICKS;
    expect(waited.map((ticks) => ticks - NIGHT_TICKS)).toEqual([
      whole,
      NIGHT_TICKS + 2,
      whole + NIGHT_TICKS + 1,
      whole + NIGHT_TICKS,
      whole + 2,
      whole + 1,
    ]);
  });

  it('sigue teniendo hambre, y se puede perder allí', () => {
    const w = playing();
    Object.assign(w, waiting, { clock: 0, food: 1, beastHp: 20 });
    const { food } = w;
    w.step();
    expect(w.food).toBeLessThan(food);
    for (let i = 0; i < sec(30) && w.phase === Phase.Playing; i++) w.step();
    expect(w).toMatchObject({ phase: Phase.Lost, food: 0, leg: Leg.Pass });
  });

  it('quien entra, vuelve o ya estaba sabe dónde está la bestia, y otra travesía empieza en el camino', () => {
    const host = new GameHost(1, () => 7);
    host.join();
    host.join();
    host.command(0, { t: 'start' });
    const told = (): Leg[] => [...host.step()!.values()].map(({ snapshot }) => decodeSnapshot(snapshot).leg);
    expect(told()).toEqual([Leg.Road, Leg.Road]);
    Object.assign(host.world, nearly);
    expect(told()).toEqual([Leg.Pass, Leg.Pass]);
    host.leave(1);
    host.join();
    expect(told()).toEqual([Leg.Pass, Leg.Pass]);
    host.setAbsent(1, true);
    Object.assign(host.world, waiting);
    expect(told()).toEqual([Leg.LastNight, Leg.LastNight]);
    host.setAbsent(1, false);
    host.reconnect(1);
    expect(told()).toEqual([Leg.LastNight, Leg.LastNight]);
    host.world.phase = Phase.Won;
    host.command(0, { t: 'restart' });
    expect(told()).toEqual([Leg.Road, Leg.Road]);
    expect(host.world.distance).toBeLessThan(1);
  });
});

interface Told {
  clock: number;
  fronts: GameEvent[];
  /** Those that came until the next one was told, and when. */
  came: { e: Enemy; clock: number }[];
}

/** The last night, tick by tick. `each` does what the team does. Without nests: whoever comes, comes over the edge. */
function lastNight(w: World, each: (w: World) => void, change: object = {}): Told[] {
  Object.assign(w, waiting, change);
  live(w);
  expect(w.leg).toBe(Leg.LastNight);
  w.enemies = [];
  const told: Told[] = [];
  let known = new Set<number>();
  while (w.leg === Leg.LastNight) {
    const { clock } = w;
    const fronts = live(w).filter(({ type }) => type === Ev.Assault);
    // It is already another day.
    if (w.leg !== Leg.LastNight) break;
    if (fronts.length > 0) told.push({ clock: clock + 1, fronts, came: [] });
    for (const e of w.enemies) if (!known.has(e.id)) told.at(-1)?.came.push({ e: { ...e }, clock: clock + 1 });
    known = new Set(w.enemies.map(({ id }) => id));
    each(w);
  }
  return told;
}
const kill = (w: World): void => void (w.enemies = []);
const nobody = (): void => {};
/** Enough of them that nobody takes the shell for a clear one. */
const hard = (players: number, seed?: number): World => playing(players, seed, Difficulty.Hard);

const sum = (all: number[]): number => all.reduce((a, b) => a + b, 0);
const costOf = (kind: number): number => PARASITES.find((parasite) => parasite.kind === kind)!.def.cost;
const size = ({ came }: Told): number => came.reduce((sum, { e }) => sum + costOf(e.kind), 0);
const angle = ({ x, y }: { x: number; y: number }): number => Math.atan2(y / 172, x / 300);
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('al amanecer de la última noche', () => {
  const ending = {
    ...last,
    leg: Leg.Return,
    distance: BEAST.journey,
    night: true,
    clock: NIGHT_TICKS - 1,
    enemies: [],
  };

  it('la luz entra por delante de la bestia y no queda ningún enemigo, sin botín, savia ni bajas para nadie', () => {
    const w = playing();
    Object.assign(w, ending);
    for (const x of [-250, 0, 250]) for (const kind of [EnemyKind.Tick, EnemyKind.Corn]) w.spawnEnemy(kind, x, 100);
    const { sap } = w;
    live(w);
    expect(w.phase).toBe(Phase.Won);
    const died: number[] = [];
    for (let i = 0; i < sec(4); i++) died.push(...live(w).flatMap(({ type, x }) => (type === Ev.Kill ? [x] : [])));
    expect(died).toEqual([250, 250, 0, 0, -250, -250]);
    expect(w).toMatchObject({ enemies: [], pickups: [], sap, night: false, phase: Phase.Won });
    expect(w.players.get(0)!.kills).toBe(0);
    // With nobody left there is nothing to wait for.
    const { clock } = w;
    live(w);
    expect(w.clock).toBe(clock);
  });

  it('un nido que quedaba sigue ahí, y quien está en el suelo se levanta', () => {
    const w = playing();
    Object.assign(w, ending);
    w.spawnEnemy(Nest.Nest, 200, 0);
    live(w);
    Object.assign(w.players.get(0)!, { downed: true, hp: 0 });
    w.events.length = 0;
    for (let i = 0; i < sec(30); i++) w.step();
    expect(w.enemies).toHaveLength(1);
    expect(w.players.get(0)!.downed).toBe(false);
  });
});

describe('los asaltos de la última noche', () => {
  it('si nadie limpia el caparazón son los previstos, a su hora, y ninguno más', () => {
    const told = lastNight(hard(2), nobody);
    expect(told.map(({ clock }) => clock)).toEqual(assaults.map(({ at }) => at - warns));
    for (const { clock, came } of told) {
      expect(came[0].clock).toBe(clock + warns);
      expect(came.at(-1)!.clock).toBeLessThanOrEqual(clock + warns + lasts);
    }
    // Of so few, one more or less is a lot.
    const sizes = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => lastNight(hard(1, seed), nobody).map(size));
    const all = sum(sizes.flat());
    assaults.forEach(({ part }, i) => expect(sum(sizes.map((one) => one[i])) / all).toBeCloseTo(part, 1));
  });

  it('cada uno dice antes por dónde viene, y casi todos son de los suyos', () => {
    for (const seed of [1, 2, 3]) {
      const told = lastNight(hard(2, seed), nobody);
      told.forEach(({ fronts, came }, i) => {
        const { leads } = assaults[i];
        for (const { x, y, a } of fronts) {
          expect(a).toBe(leads);
          expect(Math.hypot(x / 300, y / 172)).toBeCloseTo(1);
        }
        const far = came.map(({ e }) => Math.min(...fronts.map((front) => apart(angle(e), angle(front)))));
        expect(Math.max(...far)).toBeLessThan(LAST_NIGHT.width + 0.05);
        const led = came.filter(({ e }) => e.kind === leads).length / came.length;
        expect(led).toBeGreaterThan(0.5);
      });
      // With somebody else among them.
      expect(told.flatMap(({ came }, i) => came.filter(({ e }) => e.kind !== assaults[i].leads))).not.toEqual([]);
      expect(told[2].fronts).toHaveLength(LAST_NIGHT.around);
    }
  });

  it('vienen por un sitio si se juega solo, y con más gente por dos a la vez, uno frente a otro', () => {
    const fronts = (players: number): GameEvent[][] =>
      lastNight(playing(players), nobody)
        .slice(0, 2)
        .map((told) => told.fronts);
    for (const sides of fronts(1)) expect(sides).toHaveLength(1);
    for (const [one, other, ...rest] of [...fronts(2), ...fronts(4)]) {
      expect(rest).toEqual([]);
      expect(apart(angle(one), angle(other))).toBeCloseTo(Math.PI);
    }
  });

  it('a quien limpia el caparazón el siguiente le llega antes, y después de los previstos, otros cada vez mayores', () => {
    const told = lastNight(playing(4), kill);
    expect(told.length).toBeGreaterThan(assaults.length + 1);
    expect(told[1].clock).toBeLessThan(assaults[1].at - warns);
    expect(told.at(-1)!.clock).toBeLessThan(until);
    const extra = told.slice(assaults.length).map(size);
    extra.slice(1).forEach((more, i) => expect(more).toBeGreaterThan(extra[i]));
    expect(extra[1] / extra[0]).toBeCloseTo(2, 0);
    // They come by turns from one side and from everywhere, always for the heart.
    for (const { fronts } of told.slice(assaults.length)) expect(fronts[0].a).toBe(EnemyKind.Tick);
  });

  it('con uno por jugador el caparazón ya está limpio, y con uno más no', () => {
    const leave = (count: number) => (w: World) => void (w.enemies = w.enemies.slice(0, count));
    const second = (count: number): number => lastNight(hard(2), leave(count))[1].clock;
    expect(second(2 * clear)).toBeLessThan(assaults[1].at - warns);
    expect(second(2 * clear + 1)).toBe(assaults[1].at - warns);
    // The nests that are still there are not somebody to fight.
    const [, next] = lastNight(hard(2), (w) => {
      w.enemies = [];
      for (const x of [-60, 0, 60]) w.spawnEnemy(Nest.Nest, x, 80);
    });
    expect(next.clock).toBeLessThan(assaults[1].at - warns);
  });

  it('llegar una noche más tarde se paga: vienen muchos más por el borde', () => {
    // Alone they are so few that one more or less is a lot. With somebody killing, the shell never fills up.
    const some = (w: World): void => void (w.enemies = w.enemies.slice(-20));
    const all = (day: number): number => sum(lastNight(playing(3), some, { day }).map(size));
    const { expected, late } = LAST_NIGHT;
    expect(all(expected + 1) / all(expected)).toBeGreaterThan(1 + late);
    // Before that one, nothing changes but what every night grows.
    expect(all(expected) / all(expected - 1)).toBeLessThan(1.8);
  });

  it('con el caparazón lleno esperan en el borde, sin pasar del máximo', () => {
    const w = hard(4);
    let most = 0,
      full = 0;
    const each = (): void => {
      most = Math.max(most, w.enemies.length);
      if (most < MAX_ENEMIES) return;
      // Somebody dies, and another takes the place.
      if (full++ % 30 === 0) w.enemies = w.enemies.slice(1);
    };
    // Two nights late there are enough of them to fill it.
    const told = lastNight(w, each, { day: LAST_NIGHT.expected + 2 });
    expect(most).toBe(MAX_ENEMIES);
    expect(told.at(-1)!.came.length).toBeGreaterThan(3);
  });

  it('si alguien se va a mitad de la noche, los asaltos que quedan son más pequeños que los del equipo entero', () => {
    const sizes = [4, 3].map((stay) => {
      const told = lastNight(playing(4), (w) => {
        if (w.clock === assaults[0].at) for (let id = stay; id < 4; id++) w.setAbsent(id, true);
      });
      return size(told.at(-1)!);
    });
    expect(sizes[1]).toBeLessThan(sizes[0]);
    expect(sizes[1]).toBeGreaterThan(0);
  });

  describe('cuando el equipo cambia a mitad de la noche', () => {
    const at = (when: Record<number, (w: World) => void>) => (w: World) => when[w.clock]?.(w);
    const goes =
      (...ids: number[]) =>
      (w: World) =>
        ids.forEach((id) => w.setAbsent(id, true));
    const back =
      (...ids: number[]) =>
      (w: World) =>
        ids.forEach((id) => w.setAbsent(id, false));
    const comes = (w: World): void => void w.addPlayer(w.players.size);
    const changes: [string, number, (w: World) => void][] = [
      ['entra uno entre dos asaltos', 3, at({ [sec(11)]: comes })],
      ['entran tres', 1, at({ [sec(11)]: (w) => [1, 2, 3].forEach(() => comes(w)) })],
      ['entra uno mientras llegan', 3, at({ [sec(6)]: comes })],
      ['uno se va y vuelve', 4, at({ [sec(8)]: goes(3), [sec(12)]: back(3) })],
      ['tres se van y vuelven', 4, at({ [sec(3)]: goes(1, 2, 3), [sec(14)]: back(1, 2, 3) })],
      ['uno se va', 2, at({ [sec(3)]: goes(1) })],
      ['uno se va, y casi nada queda por venir', 2, at({ [sec(4)]: goes(1) })],
      ['tres se van al caer la noche', 4, at({ 1: goes(1, 2, 3) })],
    ];
    const cases = changes.flatMap(([name, players, change]) =>
      [Difficulty.Normal, Difficulty.Hard].flatMap((difficulty) =>
        [true, false].map((clears) => ({ name, players, change, difficulty, clears })),
      ),
    );

    it.each(cases)(
      '$name ($players, dificultad $difficulty, limpian: $clears): nadie llega de golpe ni sin aviso, y ningún aviso es falso',
      ({ players, change, difficulty, clears }) => {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
          const told = lastNight(playing(players, seed, difficulty), (w) => {
            change(w);
            if (clears) kill(w);
          });
          for (const { clock, came } of told) {
            expect(came.length).toBeGreaterThan(0);
            expect(came.at(-1)!.clock - clock).toBeLessThanOrEqual(warns + lasts + 1);
            for (const { clock: tick } of came) expect(came.filter((c) => c.clock === tick)).toHaveLength(1);
          }
        }
      },
    );

    it('quien entra trae a los suyos en el asalto siguiente', () => {
      const third = (each: (w: World) => void): number => size(lastNight(hard(1), each)[1]);
      expect(third(at({ [sec(11)]: comes }))).toBeGreaterThan(2 * third(nobody));
    });

    it('en la normal, quien entra trae por el borde la parte que traen los demás esa noche, y no la de otra', () => {
      const [alone, joined] = [nobody, at({ [sec(11)]: comes })].map((each) =>
        sum([1, 2, 3, 4, 5, 6].map((seed) => size(lastNight(playing(1, seed), each, { day: 3 })[1]))),
      );
      const more = (nightBudget(3, 2, Difficulty.Normal) - nightBudget(3, 1, Difficulty.Normal)) * 6;
      const left = 1 - (sec(11) / (NIGHT_TICKS * 0.7)) ** 2;
      const edge = NESTS.share + (1 - NESTS.share) * LAST_NIGHT.planned[Difficulty.Normal][0];
      const { part } = assaults[1];
      const share = part / (part + assaults[2].part);
      expect((joined - alone) / (more * left * edge * share)).toBeCloseTo(1, 0);
      expect((joined - alone) / (more * left * share)).toBeLessThan(0.85);
    });

    it('si los que se van se llevan todo lo previsto y nadie limpia el caparazón, no viene ninguno más', () => {
      const told = lastNight(playing(4), at({ [assaults[0].at]: goes(1, 2, 3) }));
      expect(told).toHaveLength(1);
    });

    it('quien se queda solo y limpia el caparazón sigue teniendo asaltos', () => {
      const told = lastNight(playing(4), (w) => {
        at({ 1: goes(1, 2, 3) })(w);
        kill(w);
      });
      expect(told.length).toBeGreaterThan(assaults.length);
    });
  });

  it('con el caparazón lleno, cuando mueren muchos los que esperaban entran a su paso, y no se pierde ninguno', () => {
    const { at } = assaults[0];
    /** Those that come of the first assault, with the shell full from the warning until that tick. */
    const first = (seed: number, room: number): Told =>
      lastNight(hard(4, seed), (w) => {
        if (w.clock < at - warns || w.clock > room) return;
        w.enemies = w.clock < room ? w.enemies.slice(0, MAX_ENEMIES) : [];
        while (w.clock < room && w.enemies.length < MAX_ENEMIES) w.spawnEnemy(Nest.Nest, 0, 100);
      })[0];
    for (const seed of [1, 2, 3]) {
      const room = at + sec(5);
      const late = first(seed, room).came.filter(({ e }) => e.kind !== Nest.Nest);
      const usual = first(seed, 0);
      expect(late[0].clock).toBeGreaterThan(room);
      expect(sum(late.map(({ e }) => costOf(e.kind))) / size(usual)).toBeCloseTo(1, 0);
      // As long as if they had not had to wait, and not one in every tick.
      expect(late.at(-1)!.clock - late[0].clock).toBeGreaterThan(0.7 * lasts);
    }
  });

  it('en una noche cualquiera, quien entra al caer trae tantos como si hubiera estado desde el principio', () => {
    const { Normal } = Difficulty;
    const all = [1, 2, 3, 4, 5, 6].map((seed) => {
      const w = playing(1, seed);
      // Without nests, all of them come over the edge.
      Object.assign(w, { day: 4, clock: DAY_TICKS - 1, enemies: [] });
      live(w);
      w.addPlayer(1);
      let cost = 0;
      while (w.night) {
        live(w);
        cost += sum(comers(w).map(({ kind }) => costOf(kind)));
        w.enemies = [];
      }
      return cost / nightBudget(4, 2, Normal);
    });
    expect(sum(all) / all.length).toBeCloseTo(1, 1);
  });

  it.each([
    ['una noche cualquiera', { leg: Leg.Road }],
    ['la última de una etapa', { leg: Leg.Pass, distance: BEAST.journey }],
  ])('quien vuelve al final de %s trae a los suyos esa noche: de día no sube nadie', (_, where) => {
    const w = hard(2);
    Object.assign(w, where, { clock: DAY_TICKS - 1, enemies: [] });
    w.setAbsent(1, true);
    while (!w.night || w.clock < sec(28)) live(w);
    w.setAbsent(1, false);
    while (w.night) live(w);
    w.enemies = [];
    let climbed = 0;
    while (w.clock < DAY_TICKS - 1) {
      live(w);
      climbed += comers(w).length;
      // Nor out of the nests: nobody opens them.
      w.enemies = [];
    }
    expect(climbed).toBe(0);
  });

  it('las demás noches no tienen ninguno, tampoco la que ya caía cuando la bestia llegó', () => {
    for (const distance of [0, nearly.distance]) {
      const w = playing(2);
      Object.assign(w, { clock: DAY_TICKS - 1, enemies: [] });
      live(w);
      w.distance = distance;
      const seen: number[] = [];
      while (w.night) seen.push(...live(w).map(({ type }) => type));
      expect(seen).not.toContain(Ev.Assault);
      expect(comers(w).length).toBeGreaterThan(0);
      expect(w).toMatchObject({ phase: Phase.Playing, leg: distance > 0 ? Leg.Pass : Leg.Road });
    }
  });
});
