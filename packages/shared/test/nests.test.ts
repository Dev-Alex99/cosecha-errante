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
    w.shoot(slingshot(0), 0, p.mover.x, p.mover.y);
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
    const w = playing();
    const [nest] = nestsOf(w);
    nest.brood = 6.3;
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

describe('la noche cuenta a quien trabajó el día', () => {
  const HARD = Difficulty.Hard;
  /** Enemies that come over the edge in a whole second night, of about what each one costs. */
  function comers(players: number, atDusk: (w: World) => void, atDawn: (w: World) => void = () => {}): number {
    const w = new World(7);
    w.setDifficulty(HARD);
    for (let id = 0; id < players; id++) w.addPlayer(id);
    w.start();
    w.day = 2;
    w.enemies = [];
    atDawn(w);
    run(w, DAY_TICKS - 1);
    atDusk(w);
    const known = new Set<number>();
    run(w, NIGHT_TICKS, () => {
      // Nobody fights, so that there is always room.
      for (const { id } of comersOf(w)) known.add(id);
      w.enemies = [];
    });
    expect(w.phase).toBe(Phase.Playing);
    return known.size;
  }

  it('quien se esconde al anochecer quita menos enemigos que los que él mataría', () => {
    const all = comers(2, () => {}),
      alone = comers(1, () => {}),
      hidden = comers(2, (w) => w.setAbsent(1, true));
    expect(hidden).toBeGreaterThan(alone * 1.2);
    expect(hidden).toBeLessThan(all * 0.9);
    const [one, two] = NIGHT.byTeam[HARD];
    expect(hidden / all).toBeCloseTo((one + NIGHT.forTheGone * (two - one)) / two, 1);
  });

  it('irse con la noche empezada da lo mismo que antes de que empiece', () => {
    const before = comers(2, (w) => w.setAbsent(1, true));
    const after = comers(2, (w) => {
      w.step();
      expect(w.night).toBe(true);
      w.setAbsent(1, true);
    });
    expect(Math.abs(after - before)).toBeLessThanOrEqual(2);
  });

  it('irse más tarde quita lo mismo de lo que queda, y solo cuenta lo trabajado ese día', () => {
    /** What is left to come: nothing outside shows it at once. */
    const left = (w: World): number => (Reflect.get(w, 'wave') as { budget: number }).budget;
    const [one, two] = NIGHT.byTeam[Difficulty.Normal];
    const w = playing(2);
    run(w, DAY_TICKS + sec(10));
    const before = left(w);
    w.setAbsent(1, true);
    expect(left(w) / before).toBeCloseTo((one + NIGHT.forTheGone * (two - one)) / two, 5);
    // Gone since that night: the next day nobody worked for them.
    run(w, NIGHT_TICKS - sec(10) + DAY_TICKS);
    expect(w).toMatchObject({ day: 2, night: true });
    const alone = nightBudget(2, 1, Difficulty.Normal) * (1 - NESTS.share);
    expect(left(w)).toBeLessThanOrEqual(alone);
    expect(left(w)).toBeGreaterThan(alone - 3);
  });

  it('quien faltó todo el día no cuenta', () => {
    const away = (w: World): void => w.setAbsent(1, true);
    expect(comers(2, () => {}, away)).toBe(comers(1, () => {}));
  });
});
