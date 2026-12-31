import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BROOD,
  Crop,
  ENEMIES,
  Ev,
  FIRST_REIGN,
  NIGHT_TICKS,
  Nest,
  PLAYER,
  PLOTS,
  QUEEN,
  Shot,
  Stage,
  sec,
  type Enemy,
  type World,
} from '../src/index.ts';
import { DASH } from '../src/content/minds/queen.ts';
import { awakened, bare, facing, live, ripe, until } from './queen-scene.ts';

const player = (w: World, x: number, y: number, id = 0): void => void Object.assign(w.players.get(id)!.mover, { x, y });
const laid = (w: World): Enemy[] => w.enemies.filter(({ kind }) => kind === Nest.Brood);

describe('segunda fase: anida', () => {
  function nesting(): { w: World; queen: Enemy } {
    const { w, queen } = facing(-120, -60);
    queen.brood = 1;
    until(w, () => laid(w).length > 0, 3);
    return { w, queen };
  }

  it('en la primera no pone ninguno; en la segunda, a su lado, y mientras lo pone se la ve hacerlo', () => {
    const { w, queen } = facing(-200, -60);
    for (let i = 0; i < sec(4); i++) {
      live(w);
      expect(queen.state).not.toBe('lay');
    }
    const second = nesting();
    const [nest] = laid(second.w);
    expect(Math.hypot(nest.x - second.queen.x, nest.y - second.queen.y)).toBeLessThan(45);
    expect(nest).toMatchObject({ state: 'laid' });
    expect(nest.brood).toBeGreaterThan(0);
  });

  it('si nadie lo abre, a los 8 s sale lo que tiene dentro, y luego no queda nada', () => {
    const { w } = nesting();
    const [nest] = laid(w);
    /** By the state in which it was when each of them came out. */
    const out = { laid: 0, open: 0 };
    let ticks = 0;
    for (; w.enemies.includes(nest) && ticks < sec(20); ticks++) {
      live(w);
      const all = w.enemies.length;
      w.enemies = w.enemies.filter((e) => ENEMIES[e.kind].family !== 'parasite');
      out[nest.state as keyof typeof out] += all - w.enemies.length;
    }
    expect(out).toEqual({ laid: 0, open: expect.any(Number) });
    expect(out.open).toBeGreaterThan(0);
    expect(ticks).toBeGreaterThanOrEqual(BROOD.hatches);
  });

  it.each([
    ['una llamarada', Crop.Chili, true],
    ['una bomba', Crop.Pumpkin, true],
    ['el maíz', Crop.Corn, false],
  ])('%s: %#', (_, crop, breaks) => {
    const { w, queen } = nesting();
    const [nest] = laid(w);
    // She does not lay another one meanwhile.
    Object.assign(queen, { state: 'climb', age: -999 });
    w.stock[crop] = 1;
    player(w, nest.x + 40, nest.y);
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: Math.round(nest.x), ay: Math.round(nest.y), buttons: 2, crop });
    let parasites = 0;
    // Before the next assault of the night.
    for (let i = 0; i < sec(3); i++) {
      live(w);
      parasites += w.enemies.filter((e) => ENEMIES[e.kind].family === 'parasite').length;
    }
    expect(laid(w).length).toBe(breaks ? 0 : 1);
    expect(parasites).toBe(0);
  });
});

describe('sus puestas', () => {
  it.each([-1, 1])('pone una cada 9 s, del lado del corazón: %i', (side) => {
    const { w, queen } = facing(side * 200, -60);
    queen.brood = 1;
    const at: number[] = [],
      inwards: number[] = [];
    for (let i = 0; i < sec(25); i++) {
      live(w);
      for (const nest of laid(w)) {
        at.push(i);
        inwards.push((queen.x - nest.x) * side);
      }
      w.enemies = [queen];
    }
    expect(inwards[0]).toBeGreaterThan(0);
    expect(at.length).toBeGreaterThan(1);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(QUEEN.lays);
  });

  it('lo que hay dentro sale de uno en uno, seguido, y una vez abierta ya no se puede romper', () => {
    const { w, queen } = facing(-200, -60);
    const nest = w.spawnEnemy(Nest.Brood, 100, 0)!;
    nest.brood = 10;
    Object.assign(queen, { state: 'climb', age: -999 });
    const out: number[] = [];
    let closed = 0,
      most = 0,
      reached = 0;
    for (let i = 0; w.enemies.includes(nest) && i < sec(40); i++) {
      if (nest.state === 'laid') closed++;
      live(w);
      const came = w.enemies.filter((e) => ENEMIES[e.kind].family === 'parasite').length;
      most = Math.max(most, came);
      if (came > 0) out.push(i);
      if (nest.state === 'open' && w.targets().includes(nest)) reached++;
      w.enemies = w.enemies.filter((e) => e === queen || e === nest);
    }
    expect([most, reached]).toEqual([1, 0]);
    // The screen fills it up until then.
    expect(ENEMIES[Nest.Brood].states.laid.ticks).toBe(closed);
    const waits = out.slice(1).map((tick, i) => tick - out[i]);
    expect(waits.length).toBeGreaterThan(2);
    expect(Math.min(...waits)).toBeGreaterThan(sec(0.5));
    expect(Math.max(...waits)).toBeLessThan(sec(4));
  });

  it('su golpe al suelo no las rompe', () => {
    const { w, queen } = facing(-120, -60);
    const nest = w.spawnEnemy(Nest.Brood, -90, -60)!;
    nest.brood = 9;
    Object.assign(queen, { state: 'raise', age: 0 });
    until(w, () => queen.state === 'slam', 2);
    expect(nest.hp).toBe(nest.maxHp);
  });

  it('ni a ella ni a ellas las empuja un golpe', () => {
    const { w, queen } = facing(-120, -60);
    const nest = w.spawnEnemy(Nest.Brood, 60, 0)!;
    for (const e of [queen, nest]) w.hurtEnemy(e, 15, 1, 0, 200, 0);
    expect([queen, nest].map(({ kx }) => kx)).toEqual([0, 0]);
  });
});

describe('tercera fase: embiste', () => {
  it('sin el vestido cada golpe le quita lo mismo haga lo que haga, y una planta despierta, más; clavada, aún más', () => {
    const loses = (state: string, blow: (w: World, queen: Enemy) => void): number => {
      const { w, queen } = facing();
      Object.assign(queen, { state });
      blow(w, queen);
      return Math.round(queen.maxHp - queen.hp);
    };
    const doing = ['walk', 'run', 'aim', 'charge', 'skid', 'gnash', 'rend', 'stuck'];
    expect(doing.map((state) => loses(state, (w, e) => w.hurtEnemy(e, 12, 1, 0, 0, 0)))).toEqual([
      9, 12, 12, 12, 12, 12, 12, 16,
    ]);
    expect(doing.map((state) => loses(state, (w, e) => w.trample(e, 10, 1, 0, 0)))).toEqual([
      10, 15, 15, 15, 15, 15, 15, 20,
    ]);
  });

  it('a lo que no pisa no le hace nada, ni a lo que aún crece', () => {
    const { w, queen } = bare(PLOTS[1].x - 110, PLOTS[1].y);
    player(w, PLOTS[1].x + 60, PLOTS[1].y);
    until(w, () => queen.state === 'charge', 3);
    player(w, 280, 100);
    const end = { x: queen.dx, y: queen.dy };
    const far = PLOTS.findIndex(({ y }, i) => i < w.plots.length && Math.abs(y - PLOTS[1].y) > 60);
    ripe(w, 1, far);
    w.plots[1].stage = Stage.Growing;
    awakened(w, -end.x, 100);
    until(w, () => queen.state !== 'charge', 3);
    expect(Math.hypot(queen.x - end.x, queen.y - end.y)).toBeLessThan(3);
    expect([1, far].map((i) => w.plots[i].stage)).toEqual([Stage.Growing, Stage.Ripe]);
  });

  it('choca con una sola planta, y las dos se llevan su golpe', () => {
    const { w, queen } = bare(-120, 0);
    const plants = [-4, 4].map((y) => awakened(w, -60, y)),
      whole = queen.hp;
    Object.assign(queen, { state: 'charge', age: 0, dx: 120, dy: 0 });
    until(w, () => queen.state !== 'charge', 1);
    expect(queen.state).toBe('stuck');
    expect(whole - queen.hp).toBeCloseTo(DASH.crash * 2);
    expect(plants.map(({ hp, maxHp }) => Math.round(maxHp - hp))).toEqual([QUEEN.crushes, 0]);
  });

  it.each(['stuck', 'skid'])('después de una embestida tarda en volver a avisar: %s', (state) => {
    const { w, queen } = bare();
    Object.assign(queen, { state, age: 0 });
    until(w, () => queen.state === 'run', 3);
    let rests = 0;
    for (; queen.state === 'run' && rests < sec(9); rests++) live(w);
    expect(queen.state).toBe('aim');
    expect(rests).toBeGreaterThanOrEqual(DASH.rests - 1);
    expect(rests).toBeLessThan(DASH.rests + 3);
  });

  it('y cuando se queda en el corazón lo muerde cada 1,8 s', () => {
    const { w, queen } = bare(0, 0);
    Object.assign(w, { clock: NIGHT_TICKS, overtime: QUEEN.rages });
    const bites: number[] = [];
    for (let i = 0; i < sec(8); i++) {
      live(w);
      w.enemies = [queen];
      if (w.events.some(({ type }) => type === Ev.HeartHurt)) bites.push(i);
    }
    expect((bites[2] - bites[1]) / sec(1)).toBeCloseTo(1.8, 1);
  });

  it('avisa un segundo de hasta dónde llega, y ni ella ni el aviso cambian después', () => {
    const { w, queen } = bare();
    player(w, 40, 0);
    until(w, () => queen.state === 'aim', 1);
    const [told] = w.projectiles.filter(({ kind }) => kind === Shot.Rush);
    // Beyond whoever she goes for.
    expect(told.x).toBeGreaterThan(40 + 40);
    player(w, 40, 90);
    const { x, y } = queen;
    let warned = 0;
    for (; queen.state === 'aim'; warned++) live(w);
    expect(warned / sec(1)).toBeCloseTo(FIRST_REIGN.aims, 1);
    expect([queen.x, queen.y]).toEqual([x, y]);
    expect(w.projectiles.filter(({ kind }) => kind === Shot.Rush)).toEqual([]);
    until(w, () => queen.state === 'stuck', 2);
    expect(Math.hypot(queen.x - told.x, queen.y - told.y)).toBeLessThan(3);
    expect(w.players.get(0)!.hp).toBe(PLAYER.hp);
  });

  it('a quien sigue ahí le da una vez y se para; esquivada, se queda clavada y cada golpe le quita más', () => {
    const { w, queen } = bare();
    player(w, 20, 0);
    until(w, () => queen.state === 'skid', 3);
    expect(w.players.get(0)!.hp).toBe(PLAYER.hp - FIRST_REIGN.rams);

    const other = bare();
    player(other.w, 20, 0);
    until(other.w, () => other.queen.state === 'charge', 3);
    player(other.w, 20, 100);
    until(other.w, () => other.queen.state === 'stuck', 3);
    const loses = (state: string): number => {
      const { w, queen } = facing();
      Object.assign(queen, { state });
      w.hurtEnemy(queen, 12, 1, 0, 0, 0);
      return queen.maxHp - queen.hp;
    };
    expect(['walk', 'run', 'stuck'].map(loses).map(Math.round)).toEqual([9, 12, 16]);
  });

  it('va a por quien le hizo daño el último, y si está en el suelo o se ha ido, a por quien esté más cerca', () => {
    const aims = (change: object): number => {
      const { w, queen } = bare(0, -100, 2);
      player(w, 60, -100, 0);
      player(w, -160, -100, 1);
      queen.lastHitBy = 1;
      Object.assign(w.players.get(1)!, change);
      w.step();
      expect(queen.state).toBe('aim');
      return Math.sign(queen.dx);
    };
    expect([{}, { downed: true }, { absent: true }].map(aims)).toEqual([-1, 1, 1]);
  });

  it('se traga lo maduro que pisa, y lo que está a punto de despertar despierta y la para en seco', () => {
    const across = (stage: number): { w: World; queen: Enemy } => {
      const { w, queen } = bare(PLOTS[1].x - 110, PLOTS[1].y);
      player(w, PLOTS[1].x + 60, PLOTS[1].y);
      until(w, () => queen.state === 'charge', 3);
      player(w, 280, 100);
      ripe(w, 1);
      w.plots[1].stage = stage;
      queen.hp = queen.maxHp * 0.3;
      until(w, () => queen.state !== 'charge', 3);
      return { w, queen };
    };
    const eaten = across(Stage.Ripe);
    expect(eaten.queen.hp / eaten.queen.maxHp).toBeCloseTo(0.3 + DASH.heals);
    expect([eaten.w.plots[1].stage, eaten.queen.state]).toEqual([Stage.Empty, 'stuck']);

    const { w, queen } = across(Stage.Restless);
    expect(queen.state).toBe('stuck');
    // At the plant, and not at the end of her way.
    expect(Math.abs(queen.x - PLOTS[1].x)).toBeLessThan(50);
    expect(queen.hp / queen.maxHp).toBeLessThan(0.3);
    expect(w.enemies.some((e) => ENEMIES[e.kind].family === 'awakened')).toBe(true);
  });

  it('rompe sus propios nidos si pasa por encima, y de ellos no sale nadie', () => {
    const { w, queen } = bare(-120, 0);
    w.spawnEnemy(Nest.Brood, -40, 0)!.brood = 9;
    player(w, 60, 0);
    until(w, () => queen.state === 'charge', 3);
    let broken = 0;
    until(
      w,
      () => {
        broken += w.events.filter(({ type, a }) => type === Ev.Kill && a === Nest.Brood).length;
        return queen.state !== 'charge';
      },
      3,
    );
    expect([broken, laid(w)]).toEqual([1, []]);
  });

  it('pasada la noche, después de cada embestida muerde el corazón, la llame quien la llame', () => {
    const { w, queen } = bare(-120, 40);
    w.clock = NIGHT_TICKS;
    const did: string[] = [];
    until(
      w,
      () => {
        player(w, queen.x > 0 ? -200 : 200, 120);
        if (did.at(-1) !== queen.state) did.push(queen.state);
        return did.filter((state) => state === 'rend').length === 2;
      },
      40,
    );
    expect(did.filter((state) => state === 'charge' || state === 'rend')).toEqual(['charge', 'rend', 'charge', 'rend']);
    expect(w.beastHp).toBeLessThan(BEAST.hp);
  });

  it('y medio minuto más tarde ya no embiste a nadie: se queda mordiéndolo', () => {
    const { w, queen } = bare(-60, 0);
    Object.assign(w, { clock: NIGHT_TICKS, overtime: QUEEN.rages });
    const done = new Set<string>();
    for (let i = 0; i < sec(12); i++) {
      live(w);
      w.enemies = [queen];
      w.hurtEnemy(queen, 0.01, 1, 0, 0, 0);
      done.add(queen.state);
    }
    expect(done).toEqual(new Set(['run', 'gnash', 'rend']));
  });

  it('con todos en el suelo va al corazón', () => {
    const { w, queen } = bare(-100, 0);
    for (let i = 0; i < sec(10) && queen.state !== 'rend'; i++) {
      Object.assign(w.players.get(0)!, { downed: true, hp: 0, downT: 0 });
      Object.assign(w, { beastHp: BEAST.hp, food: 50 });
      w.step();
    }
    expect(queen.state).toBe('rend');
    expect(Math.hypot(queen.x, queen.y)).toBeLessThan(60);
  });
});

describe('las plantas despiertas la gastan, pero no la vencen solas', () => {
  it.each([
    [0, 0.78],
    [1, 0.6],
    [2, 0.42],
    [3, 0],
  ])('perdidas %i partes de su vida, solo un disparo le arranca la siguiente, aunque sea una piedra', (brood, next) => {
    const { w, queen } = brood < 3 ? facing(-120, -60) : bare();
    queen.brood = brood;
    for (let i = 0; i < 200; i++) w.trample(queen, 40, 1, 0, 0);
    expect(queen.hp - next * queen.maxHp).toBeCloseTo(1);
    const left = (queen.hp -= 0.5);
    w.trample(queen, 40, 1, 0, 0);
    expect(queen.hp).toBeCloseTo(left);
    w.hurtEnemy(queen, 5, 1, 0, 0, 0);
    expect(queen.hp).toBeCloseTo(next * queen.maxHp);
  });

  it('tampoco cuando choca contra una', () => {
    const { w, queen } = bare();
    queen.hp = 5;
    w.trample(queen, DASH.crash, 1, 0, 0);
    expect(queen.hp).toBeCloseTo(1);
  });
});

it('andar es un solo gesto: no vuelve a empezar en cada tick', () => {
  const { w, queen } = facing(-200, -60);
  live(w);
  expect(queen.state).toBe('walk');
  const { age } = queen;
  for (let i = 0; i < 5; i++) live(w);
  expect(queen).toMatchObject({ state: 'walk', age: age + 5 });
});

it('el fuego no le quita otra parte mientras está bajo el caparazón', () => {
  const { w, queen } = facing(-200, -60);
  Object.assign(queen, { state: 'dive', age: 0, dx: 100, dy: 0, brood: 1, hp: 1 });
  live(w);
  expect(queen).toMatchObject({ state: 'dive', brood: 1, hp: 1 });
});
