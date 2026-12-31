import { describe, expect, it } from 'vitest';
import { nightBudget } from '../src/systems/spawns.ts';
import {
  Btn,
  Crop,
  DAY_TICKS,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  MAX_ENEMIES,
  MAX_PLAYERS,
  NESTS,
  NIGHT,
  NIGHT_TICKS,
  PLOTS,
  Phase,
  World,
  sec,
  computeStats,
  slingshot,
  type CropKind,
  type Enemy,
} from '../src/index.ts';

const NEST = EnemyKind.Nest;
const nestsOf = (w: World): Enemy[] => w.enemies.filter(({ kind }) => kind === NEST);
const comersOf = (w: World): Enemy[] => w.enemies.filter(({ kind }) => kind !== NEST);

function playing(players = 1, seed = 7): World {
  const w = new World(seed);
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  return w;
}

/** The game goes on whatever happens. */
function run(w: World, ticks: number, each: () => void = () => {}): void {
  for (let i = 0; i < ticks; i++) {
    Object.assign(w, { beastHp: 200, food: 50 });
    for (const p of w.players.values()) Object.assign(p, { hp: 100, downed: false });
    w.step();
    each();
    w.events.length = 0;
  }
}

/** The player stands next to it, aims at it and uses a crop, or the sling. */
function blow(w: World, nest: Enemy, weapon: CropKind | 'sling'): void {
  const p = w.players.get(0)!;
  Object.assign(p.mover, { x: nest.x - 40, y: nest.y, useCd: 0, fireCd: 0 });
  if (weapon === 'sling') {
    w.shoot(slingshot(0, computeStats([])), 0, p.mover.x, p.mover.y);
    return;
  }
  w.stock[weapon] = 1;
  const at = { ax: Math.round(nest.x), ay: Math.round(nest.y) };
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ...at, buttons: Btn.Use, crop: weapon });
}

describe('los nidos', () => {
  it.each([1, 2, 3, 4])('al empezar y en cada amanecer hay uno por jugador (%i), dentro del caparazón', (players) => {
    const w = playing(players);
    expect(nestsOf(w)).toHaveLength(players);
    expect(comersOf(w)).toEqual([]);
    const first = nestsOf(w).map(({ id }) => id);
    run(w, DAY_TICKS + NIGHT_TICKS);
    expect(w).toMatchObject({ day: 2, night: false });
    expect(nestsOf(w)).toHaveLength(players);
    expect(nestsOf(w).some(({ id }) => first.includes(id))).toBe(false);
    for (const { x, y, state } of nestsOf(w)) {
      expect(state).toBe('shut');
      expect(Math.hypot(x / 300, y / 172)).toBeCloseTo(NESTS.ring);
      // Nobody has to choose between a plot and a nest with the same key press or the same shot.
      for (const plot of PLOTS) expect(Math.hypot(plot.x - x, plot.y - y)).toBeGreaterThan(20);
    }
  });

  it('entre todos guardan su parte de la noche', () => {
    for (let players = 1; players <= MAX_PLAYERS; players++) {
      const w = playing(players);
      const inside = nestsOf(w).reduce((sum, { brood }) => sum + brood, 0);
      expect(inside).toBeCloseTo(nightBudget(1, players, Difficulty.Normal) * NESTS.share);
    }
  });

  it('caben aunque el prado esté lleno', () => {
    const w = playing(4);
    w.enemies = [];
    for (let i = 0; i < MAX_ENEMIES; i++) w.spawnEnemy(EnemyKind.Wasp, i, 0);
    Object.assign(w, { night: true, clock: NIGHT_TICKS - 1 });
    w.step();
    expect(nestsOf(w)).toHaveLength(4);
  });

  it.each([1, 4])('una unidad de chile o de calabaza abre uno, con %i jugadores', (players) => {
    for (const crop of [Crop.Chili, Crop.Pumpkin]) {
      const w = playing(players);
      const [nest] = nestsOf(w);
      blow(w, nest, crop);
      run(w, sec(2.5));
      expect(nest.state).toBe('open');
      expect(w.players.get(0)!.kills).toBe(1);
      expect(comersOf(w).length).toBeGreaterThan(0);
    }
  });

  it('las piedras y el maíz rebotan, y se nota', () => {
    for (const weapon of ['sling', Crop.Corn] as const) {
      const w = playing();
      const [nest] = nestsOf(w);
      blow(w, nest, weapon);
      const hits: number[] = [];
      run(w, sec(1), () =>
        hits.push(...w.events.filter((e) => e.type === Ev.Hit && e.target === NEST).map((e) => e.a)),
      );
      expect(new Set(hits)).toEqual(new Set([0]));
      expect(nest).toMatchObject({ state: 'shut', hp: nest.maxHp, hurt: 0 });
      expect(w.projectiles).toEqual([]);
    }
  });

  it('nada lo mueve, ni cerrado ni abierto', () => {
    const w = playing();
    const [nest] = nestsOf(w);
    const { x, y } = nest;
    w.spawnEnemy(EnemyKind.Pumpkin, x + 3, y);
    blow(w, nest, Crop.Chili);
    run(w, sec(3), () => expect([nest.x, nest.y]).toEqual([x, y]));
  });

  it('abierto de día suelta todo lo suyo seguido, y desaparece', () => {
    const w = playing();
    const [nest] = nestsOf(w);
    nest.brood = 4;
    w.killEnemy(nest);
    const came: number[] = [];
    const known = new Set<number>();
    run(w, sec(3), () => {
      for (const { id } of comersOf(w)) {
        if (!known.has(id)) came.push(w.tick);
        known.add(id);
      }
    });
    expect(came).toHaveLength(4);
    expect(came.slice(1).map((tick, i) => tick - came[i])).toEqual([NESTS.every, NESTS.every, NESTS.every]);
    expect(nestsOf(w)).toEqual([]);
  });

  it('el fuego de antes se apaga al abrirse: si no, volvería a romperse', () => {
    const w = playing();
    const [nest] = nestsOf(w);
    nest.brood = 20;
    nest.burn = 60;
    w.killEnemy(nest);
    run(w, 1);
    expect(nest).toMatchObject({ burn: 0, hp: nest.maxHp });
  });

  it('un golpe que le quita vida no lo empuja, y a un parásito sí', () => {
    const w = playing();
    const [nest] = nestsOf(w);
    const wasp = w.spawnEnemy(EnemyKind.Wasp, 0, 0)!;
    for (const e of [nest, wasp]) w.hurtEnemy(e, 15, 3, 4, 50, 0);
    expect(nest).toMatchObject({ hp: nest.maxHp - 4, kx: 0, ky: 0 });
    expect([wasp.kx, wasp.ky]).toEqual([30, 40]);
  });

  it('abierto ya no se le puede hacer nada', () => {
    const w = playing();
    const [nest] = nestsOf(w);
    nest.brood = 20;
    w.killEnemy(nest);
    expect(w.targets()).not.toContain(nest);
  });

  it('el que nadie abre se abre solo al anochecer, poco a poco y sin que cuente para nadie', () => {
    const w = new World(7);
    w.setDifficulty(Difficulty.Hard);
    w.addPlayer(0);
    w.start();
    const [nest] = nestsOf(w);
    // Not a whole number: what is left over must not leave it stuck.
    expect(nest.brood).toBeCloseTo(7.6);
    nest.lastHitBy = 0;
    run(w, DAY_TICKS - 1);
    expect(nest.state).toBe('shut');
    const known = new Set<number>();
    let last = 0;
    run(w, NIGHT_TICKS - 1, () => {
      if (nest.hp > 0) last = w.clock;
      for (const { id, x, y } of comersOf(w)) if (Math.hypot(x - nest.x, y - nest.y) < 8) known.add(id);
      // So that whoever comes out later is not pushed away before it is seen.
      w.enemies = w.enemies.filter(({ id }) => !known.has(id));
    });
    expect(known.size).toBeGreaterThanOrEqual(4);
    expect(nest.hp).toBe(0);
    expect(w.players.get(0)!.kills).toBe(0);
    // Not all at once, and with time left to put an end to them.
    expect(last).toBeGreaterThan(sec(5));
    expect(last).toBeLessThan(NIGHT_TICKS * 0.8);
  });

  it('de media sale lo que hay dentro, aunque no llegue para uno entero', () => {
    const GAMES = 600,
      INSIDE = 2.5;
    let came = 0;
    for (let seed = 1; seed <= GAMES; seed++) {
      const w = playing(1, seed);
      const [nest] = nestsOf(w);
      nest.brood = INSIDE;
      w.killEnemy(nest);
      for (let i = 0; i < sec(1); i++) w.step();
      came += comersOf(w).reduce((sum, e) => {
        const def = ENEMIES[e.kind];
        return sum + (def.family === 'parasite' ? def.cost : 0);
      }, 0);
    }
    expect(came / GAMES).toBeGreaterThan(INSIDE * 0.93);
    expect(came / GAMES).toBeLessThan(INSIDE * 1.07);
  });
});

describe('la noche depende de quién trabaja el día y quién está de noche, no de un instante', () => {
  const HARD = Difficulty.Hard,
    DAY = 3,
    /** From the dawn of that day. */
    DUSK = DAY_TICKS,
    NEXT_DAWN = DAY_TICKS + NIGHT_TICKS;
  type Away = (tick: number) => boolean;
  const between =
    (from: number, to: number): Away =>
    (tick) =>
      tick >= from && tick < to;
  const never: Away = () => false,
    always: Away = () => true;

  interface Plan {
    /** All but the first, from a second before that dawn on. */
    away?: Away;
    /** Tick at which somebody breaks every nest there is. */
    breaks?: number;
    players?: number;
    /** They enter or leave the room, instead of losing the connection. */
    seats?: boolean;
  }

  /** What all the enemies of that day and its night cost, in nests or over the edge. Nobody fights: there is always room. */
  function comers({ away = never, breaks, players = 4, seats = false }: Plan): number {
    const w = new World(7);
    w.setDifficulty(HARD);
    for (let id = 0; id < players; id++) w.addPlayer(id);
    w.start();
    Object.assign(w, { day: DAY - 1, night: true, clock: NIGHT_TICKS - sec(1), enemies: [] });
    let cost = 0;
    for (let tick = -sec(1); tick < NEXT_DAWN - 1; tick++) {
      for (let id = 1; id < players; id++) {
        const out = away(tick);
        if (!seats) w.setAbsent(id, out);
        else if (out && w.players.has(id)) w.removePlayer(id);
        else if (!out && !w.players.has(id)) w.addPlayer(id);
      }
      run(w, 1);
      if (tick === breaks) for (const nest of nestsOf(w)) w.killEnemy(nest);
      for (const { kind } of comersOf(w)) {
        const def = ENEMIES[kind];
        if (tick >= 0 && def.family === 'parasite') cost += def.cost;
      }
      w.enemies = nestsOf(w);
    }
    expect(w).toMatchObject({ day: DAY, night: true, phase: Phase.Playing });
    return cost;
  }
  const night = (players: number): number => nightBudget(DAY, players, HARD);

  it.each([1, 2, 3, 4])('viene la noche entera, se abran o no los nidos de día (%i)', (players) => {
    for (const breaks of [undefined, sec(5), DUSK - 5])
      expect(Math.abs(comers({ players, breaks }) - night(players))).toBeLessThan(6);
  });

  const MOMENTS = {
    'al amanecer': 0,
    'nada más amanecer': sec(2),
    'a mediodía': DUSK / 2,
    'al anochecer': DUSK,
    'nada más anochecer': DUSK + sec(2),
    'en plena noche': DUSK + sec(15),
    'al acabar la noche': NEXT_DAWN - sec(2),
  };
  describe.each(Object.entries(MOMENTS))('dos segundos %s', (_, at) => {
    const blink = between(at - sec(1), at + sec(1));

    it.each([undefined, sec(8)])('esconderse no quita nada (nidos rotos en %s)', (breaks) => {
      for (const seats of [false, true]) expect(comers({ away: blink, breaks, seats }) / night(4)).toBeCloseTo(1, 0.8);
    });

    it.each([undefined, sec(8)])('estar solo entonces no añade casi nada (nidos rotos en %s)', (breaks) => {
      const only = comers({ away: (tick) => !blink(tick), breaks });
      // Two seconds of a night or of a day of three more.
      expect(only - night(1)).toBeLessThan((night(4) - night(1)) * 0.1 + 3);
      expect(only - night(1)).toBeGreaterThan(-4);
    });
  });

  it('aparecer y desaparecer sin parar da lo mismo que estar la mitad del tiempo', () => {
    const half = comers({ away: (tick) => tick % 60 < 30 });
    const [all, alone] = [night(4), night(1)];
    // By night, the other half counts in part: what they worked by day was half of it.
    expect(half).toBeGreaterThan((all + alone) / 2 - 4);
    expect(half).toBeLessThan(all);
  });

  it('quien trabaja el día y falta toda la noche cuenta en parte, se vaya antes o después de que caiga', () => {
    const [all, alone] = [night(4), night(1)];
    for (const from of [DUSK - 2, DUSK + 2])
      for (const breaks of [undefined, sec(5)]) {
        const hidden = comers({ away: between(from, NEXT_DAWN), breaks });
        expect((hidden - alone) / (all - alone)).toBeCloseTo(NIGHT.forTheGone, 1);
      }
  });

  it('esconderse mientras salen no los hace más débiles', () => {
    const w = playing(4);
    const born = (): number => w.spawnEnemy(EnemyKind.Tick, 0, 0)!.maxHp;
    run(w, DAY_TICKS - sec(1));
    const tough = born();
    for (const id of [1, 2, 3]) w.setAbsent(id, true);
    expect(born() / tough).toBeCloseTo(1);
    run(w, sec(2));
    expect(w.night).toBe(true);
    expect(born() / tough).toBeCloseTo(1, 1);
    // The next day they have not been there at all.
    run(w, NIGHT_TICKS);
    expect(born()).toBe(ENEMIES[EnemyKind.Tick].hp);
  });

  it('faltar al principio de la noche quita menos que faltar al final', () => {
    const start = comers({ away: between(DUSK, DUSK + sec(10)) }),
      later = comers({ away: between(DUSK + sec(20), DUSK + sec(30)) });
    expect(start).toBeGreaterThan(night(4) * 0.93);
    expect(later).toBeLessThan(night(4) * 0.85);
  });

  it('quien falta todo el día y la noche no cuenta', () => {
    expect(Math.abs(comers({ away: always }) - night(1))).toBeLessThan(4);
  });

  it('quien llega ya de día trae su nido, lejos de todos, y no más de uno', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = playing(4, seed);
      for (const id of [1, 2, 3]) w.setAbsent(id, true);
      run(w, DAY_TICKS + NIGHT_TICKS);
      expect(nestsOf(w)).toHaveLength(1);
      // Around the ring, where the nests go.
      for (const { mover } of w.players.values()) {
        const a = w.random() * Math.PI * 2;
        Object.assign(mover, { x: Math.cos(a) * 225, y: Math.sin(a) * 129 });
      }
      for (const id of [1, 2, 3, 1, 2]) {
        w.setAbsent(id, true);
        w.setAbsent(id, false);
      }
      const nests = nestsOf(w);
      expect(nests).toHaveLength(4);
      for (const { x, y } of nests.slice(1)) {
        for (const { mover } of w.players.values()) expect(Math.hypot(mover.x - x, mover.y - y)).toBeGreaterThan(60);
        for (const other of nests.filter(({ x: at }) => at !== x))
          expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThan(60);
      }
      for (const { brood } of nests)
        expect(brood).toBeCloseTo((nightBudget(2, 4, Difficulty.Normal) * NESTS.share) / 4);
    }
  });

  it('lo que sobró de una noche no vacía los nidos del día siguiente', () => {
    const w = playing(4);
    // They are there only when the night falls, so the nests have too much for the one who stays.
    for (const id of [1, 2, 3]) w.setAbsent(id, true);
    run(w, DAY_TICKS - 1);
    for (const id of [1, 2, 3]) w.setAbsent(id, false);
    run(w, 1);
    for (const nest of nestsOf(w)) nest.hp = 0;
    for (const id of [1, 2, 3]) w.setAbsent(id, true);
    run(w, NIGHT_TICKS);
    w.enemies = nestsOf(w);
    const [nest] = nestsOf(w);
    expect(nest.state).toBe('shut');
    w.killEnemy(nest);
    run(w, NESTS.every * 3);
    expect(comersOf(w).length).toBeGreaterThan(1);
  });

  it('si alguien se va de día, los nidos de todos se quedan en la parte de quien sigue', () => {
    const w = playing(4);
    run(w, DAY_TICKS / 2);
    for (const id of [1, 2, 3]) w.setAbsent(id, true);
    const inside = nestsOf(w).map(({ brood }) => brood);
    expect(inside).toHaveLength(4);
    expect(inside.reduce((sum, n) => sum + n, 0)).toBeCloseTo(nightBudget(1, 1, w.difficulty) * NESTS.share);
  });
});
