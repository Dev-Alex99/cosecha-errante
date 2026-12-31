import { describe, expect, it } from 'vitest';

import {
  BEAST,
  Biome,
  Btn,
  CROPS,
  Crop,
  Deed,
  ENEMIES,
  EnemyKind,
  FROST,
  HUNGER,
  LANTERNS,
  LARDER,
  Leg,
  MOUTH,
  NIGHT_TICKS,
  PLAYER,
  PLOTS,
  Shot,
  Stage,
  choreAt,
  dayOfStretch,
  nightBudget,
  runState,
  sec,
  type BossDef,
  type Enemy,
  type World,
} from '../src/index.ts';
import { hypot } from '../src/hypot.ts';
import { live, waiting } from './queen-scene.ts';

const KIND = EnemyKind.WhiteHunger,
  { states } = ENEMIES[KIND];
const hungerOf = (w: World): Enemy => w.enemies.find(({ kind }) => kind === KIND)!;

/** Alone with it, already up there, after it has lost some parts of its life. */
function facing(state: string, lost = 0, players = 1): { w: World; hunger: Enemy } {
  const w = waiting(players);
  w.biome = Biome.Ice;
  live(w);
  const hunger = hungerOf(w);
  w.enemies = [hunger];
  w['wave'].budget = 0;
  const hp = hunger.maxHp * (lost > 0 ? HUNGER.steps[lost - 1] : 1);
  Object.assign(hunger, { x: 0, y: -60, state, age: 0, brood: lost, hp, cooldown: sec(30), dx: sec(30), dy: 0 });
  return { w, hunger };
}
const stand = (w: World, x: number, y: number, id = 0): void => void Object.assign(w.players.get(id)!.mover, { x, y });
/** Until it does that, with nobody else around. */
function until(w: World, hunger: Enemy, state: string, seconds = 20): void {
  for (let i = 0; i < sec(seconds) && hunger.state !== state; i++) live(w);
  expect(hunger.state).toBe(state);
}
const wait = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) live(w);
};
const plant = (w: World, plot: number, stage: number, t = 0): void =>
  void Object.assign(w.plots[plot], { stage, crop: Crop.Corn, t, patience: 1, compost: false });
/** One key, from where that player stands. */
function press(w: World, buttons: number, crop: number = Crop.Corn, at = { x: 0, y: 0 }): void {
  const p = w.players.get(0)!;
  Object.assign(p, { interactCd: 0 });
  p.mover.useCd = 0;
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: at.x, ay: at.y, buttons, crop });
}
const total = (units: readonly number[]): number => units.reduce((a, b) => a + b);

describe('el Hambre Blanca guarda el paso de las tierras heladas', () => {
  it('viene allí, y en ningún otro bioma', () => {
    for (const biome of Object.values(Biome)) {
      const w = waiting();
      w.biome = biome;
      live(w);
      expect(hungerOf(w) !== undefined).toBe(biome === Biome.Ice);
    }
  });

  it('de un solo golpe nunca pierde más que una parte de su vida', () => {
    for (const [lost, state, next] of [
      [0, 'walk', 'crack'],
      [2, 'walk', 'scatter'],
      [3, 'bared', 'gust'],
      [5, 'bared', 'hollow'],
      [6, 'starve', 'crave'],
    ] as const) {
      const { w, hunger } = facing(state, lost);
      w.hurtEnemy(hunger, 1e6, 1, 0, 0, 0);
      expect(hunger.hp).toBeCloseTo(HUNGER.steps[lost] * hunger.maxHp);
      expect([hunger.brood, hunger.state]).toEqual([lost + 1, next]);
    }
  });

  it('en la última etapa, con las mejoras de todo el viaje, su vida crece menos que la de la noche', () => {
    const lives = [0, 1, 2].map((stretch) => {
      const w = waiting(2);
      Object.assign(w, { biome: Biome.Ice, stretch });
      live(w);
      return hungerOf(w).maxHp / nightBudget(dayOfStretch(w), 2, w.difficulty, stretch);
    });
    expect(lives[1]).toBeCloseTo(lives[0]);
    expect(lives[2] / lives[0]).toBeCloseTo((ENEMIES[KIND] as BossDef).late?.[0][1] ?? NaN);
  });

  it('lo que se ve de ella es lo que alcanza un disparo: el cuerpo entero, y no las astas', () => {
    const hits = (up: number): boolean => {
      const { w, hunger } = facing('walk');
      Object.assign(hunger, { x: 0, y: 0 });
      const { hp } = hunger;
      stand(w, -90, -up);
      press(w, Btn.Fire, Crop.Corn, { x: 0, y: -up });
      wait(w, 20);
      return hunger.hp < hp;
    };
    expect([0, 50, 100].map(hits)).toEqual([true, true, false]);
  });

  it('cuando cae, todo su hielo se va con él', () => {
    const { w, hunger } = facing('starve', 8);
    Object.assign(w, { stock: [2, 1, 1], iced: [3, 0, 1], dimmed: [2, 5] });
    w.plots[4].frozen = true;
    w.hurtEnemy(hunger, 1e6, 1, 0, 0, 0);
    expect([w.stock, w.iced, w.dimmed]).toEqual([[5, 1, 2], [0, 0, 0], []]);
    expect(w.plots.some(({ frozen }) => frozen)).toBe(false);
  });
});

describe('la escarcha', () => {
  /** Breathing in, with something ripe in the first bed. */
  function breathing(): { w: World; hunger: Enemy } {
    const { w, hunger } = facing('walk');
    stand(w, 200, 0);
    plant(w, 1, Stage.Ripe, 40);
    Object.assign(hunger, { x: PLOTS[1].x, y: PLOTS[1].y + 60, dx: 0 });
    until(w, hunger, 'inhale', 1);
    return { w, hunger };
  }
  const marks = (w: World) => w.projectiles.filter(({ kind }) => kind === Shot.Frost);

  it('el suelo avisa de qué bancal va a helar, y lo que se cosecha antes se salva', () => {
    const { w, hunger } = breathing();
    expect(marks(w).map(({ x, y }) => ({ x, y }))).toEqual([PLOTS[1]]);
    wait(w, FROST.warns - 2);
    expect(w.plots[1].frozen).toBe(false);
    w.plots[1].stage = Stage.Empty;
    until(w, hunger, 'exhale', 1);
    expect(w.plots.map(({ frozen }) => frozen).slice(0, 6)).toEqual([true, true, true, false, false, false]);
  });

  it('hiela a quien se queda dentro', () => {
    const { w } = breathing();
    wait(w, FROST.warns - 2);
    stand(w, PLOTS[2].x, PLOTS[2].y);
    for (let i = 0; i < 4; i++) w.step();
    expect(w.players.get(0)!.hp).toBeLessThan(PLAYER.hp);
  });

  it('un golpe de chile o calabaza le corta el aliento; el maíz y las piedras, no', () => {
    for (const [damage, state] of [
      [5, 'inhale'],
      [12, 'inhale'],
      [20, 'choke'],
    ] as const) {
      const { w, hunger } = breathing();
      wait(w, 5);
      w.hurtEnemy(hunger, damage, 1, 0, 0, 0);
      expect(hunger.state).toBe(state);
      wait(w, FROST.warns);
      expect(w.plots[1].frozen).toBe(state === 'inhale');
    }
  });

  it('una planta helada ni crece ni despierta, y al soltarla sigue donde iba', () => {
    const { w } = facing('walk');
    const { restless } = CROPS[Crop.Corn];
    plant(w, 1, Stage.Restless, restless - 5);
    plant(w, 2, Stage.Growing, 10);
    for (const i of [1, 2]) w.plots[i].frozen = true;
    wait(w, 60);
    expect(w.plots.slice(1, 3)).toMatchObject([
      { stage: Stage.Restless, t: restless - 5 },
      { stage: Stage.Growing, t: 10 },
    ]);
    w.plots[1].frozen = false;
    wait(w, 8);
    expect(w.plots[1].stage).toBe(Stage.Empty);
    expect(w.enemies.some(({ kind }) => kind === EnemyKind.Corn)).toBe(true);
  });

  it('el agua suelta una planta sin regarla ni cosecharla, y hasta entonces no deja hacer nada más', () => {
    const { w } = facing('walk');
    for (const [stage, t] of [
      [Stage.Empty, 0],
      [Stage.Dry, 0],
      [Stage.Growing, 100],
      [Stage.Ripe, 30],
    ]) {
      plant(w, 1, stage, t);
      w.plots[1].frozen = true;
      stand(w, PLOTS[1].x, PLOTS[1].y);
      expect(choreAt(w, PLOTS[1].x, PLOTS[1].y, Crop.Corn)).toEqual({ deed: Deed.Water, crop: Crop.Corn, plot: 1 });
      const stock = [...w.stock];
      press(w, Btn.Interact);
      expect(w.plots[1]).toMatchObject({ stage, t, frozen: false });
      expect(w.stock).toEqual(stock);
    }
  });

  it('una llamarada suelta todo lo que alcanza, y nada de lo que tiene detrás', () => {
    const { w } = facing('walk');
    for (const i of [0, 1, 2, 6]) w.plots[i].frozen = true;
    stand(w, PLOTS[0].x - 30, PLOTS[0].y);
    w.stock[Crop.Chili] = 1;
    press(w, Btn.Use, Crop.Chili, PLOTS[2]);
    expect([0, 1, 2, 6].map((i) => w.plots[i].frozen)).toEqual([false, false, false, true]);
  });

  it('las langostas dejan en paz lo helado', () => {
    const { w } = facing('walk');
    plant(w, 1, Stage.Ripe);
    w.plots[1].frozen = true;
    const locust = w.spawnEnemy(EnemyKind.Locust, PLOTS[1].x, PLOTS[1].y)!;
    wait(w, 30);
    expect(locust.state).not.toBe('eat');
    expect(w.plots[1].stage).toBe(Stage.Ripe);
  });
});

describe('la ventisca', () => {
  it('en la nieve nada la toca, menos el fuego y las plantas despiertas', () => {
    const { w, hunger } = facing('stalk', 3);
    const { hp } = hunger;
    w.hurtEnemy(hunger, 80, 1, 0, 0, 0);
    expect([hunger.hp, hunger.state]).toEqual([hp, 'stalk']);
    w.trample(hunger, 5, 1, 0, 0);
    expect(hunger.state).toBe('bared');
    expect(hunger.hp).toBeLessThan(hp);

    const other = facing('stalk', 3);
    other.hunger.burn = sec(1);
    live(other.w);
    expect(other.hunger.state).toBe('bared');
  });

  it('un farol la descubre y se apaga: el siguiente paso por allí, ya no', () => {
    const { w, hunger } = facing('stalk', 3);
    const at = LANTERNS[4];
    Object.assign(hunger, { x: at.x, y: at.y });
    until(w, hunger, 'bared', 2);
    expect(w.dimmed).toEqual([4]);
    Object.assign(hunger, { x: at.x, y: at.y, state: 'stalk', age: 0 });
    wait(w, HUNGER.settles + 2);
    expect(hunger.state).toBe('stalk');
  });

  it('el chile vuelve a encender el farol', () => {
    const { w } = facing('walk');
    w.dimmed = [4, 6];
    stand(w, LANTERNS[4].x - 30, LANTERNS[4].y);
    w.stock[Crop.Chili] = 1;
    press(w, Btn.Use, Crop.Chili, LANTERNS[4]);
    expect(w.dimmed).toEqual([6]);
  });

  it('va por turnos a por alguien y a por el corazón, y siempre avisa', () => {
    const { w, hunger } = facing('stalk', 3);
    w.dimmed = LANTERNS.map((_, i) => i);
    stand(w, 100, 0);
    Object.assign(hunger, { cooldown: 0, dy: 1 });
    const done: string[] = [];
    for (let i = 0; i < sec(25); i++) {
      live(w);
      if (done.at(-1) !== hunger.state) done.push(hunger.state);
    }
    const blows = done.filter((state) => state === 'rake' || state === 'snap');
    expect(blows.slice(0, 4)).toEqual(['rake', 'snap', 'rake', 'snap']);
    const pairs = done.map((state, i) => [done[i - 1], state].join());
    for (const [blow, warning] of [
      ['rake', 'loom'],
      ['snap', 'lurk'],
    ])
      expect(new Set(pairs.filter((pair) => pair.endsWith(blow)))).toEqual(new Set([`${warning},${blow}`]));
  });

  it('a quien huye no lo persigue para siempre', () => {
    const { w, hunger } = facing('stalk', 3);
    w.dimmed = LANTERNS.map((_, i) => i);
    Object.assign(hunger, { cooldown: 0, dy: 1 });
    for (let i = 0; i < HUNGER.stalks + 2; i++) {
      stand(w, hunger.x > 0 ? -200 : 200, 0);
      live(w);
    }
    expect(hunger.dy).toBe(0);
    until(w, hunger, 'lurk', 10);
  });

  it('donde golpea desde la nieve, también hiela los bancales', () => {
    const { w, hunger } = facing('loom', 3);
    Object.assign(hunger, { x: PLOTS[1].x, y: PLOTS[1].y });
    until(w, hunger, 'rake', 3);
    expect(w.plots.slice(0, 4).map(({ frozen }) => frozen)).toEqual([true, true, true, false]);
  });
});

describe('el hambre', () => {
  /** After it has breathed the store in. */
  function gorged(stock: number[]): { w: World; hunger: Enemy } {
    const { w, hunger } = facing('crave', 6);
    w.stock = stock;
    until(w, hunger, 'gorge', 3);
    return { w, hunger };
  }

  it('hiela la mitad de lo que hay, empezando por lo que más abunda', () => {
    const { w } = gorged([6, 1, 3]);
    expect(total(w.iced)).toBe(5);
    expect(w.stock).toEqual([2, 1, 2]);
    expect(runState(w, 0).iced).toEqual(w.iced);
  });

  it('nunca deja sin salida: siempre quedan tres, y con tres o menos no toca nada', () => {
    for (const stock of [
      [2, 1, 1],
      [1, 1, 1],
      [1, 0, 0],
      [0, 0, 0],
    ]) {
      const before = total(stock);
      const { w } = gorged([...stock]);
      expect(total(w.stock)).toBe(Math.min(before, LARDER.leaves));
      expect(total(w.stock) + total(w.iced)).toBe(before);
    }
  });

  it('lo helado ocupa sitio, y cada cosa que come la bestia suelta dos', () => {
    const { w } = gorged([10, 0, 0]);
    expect([w.stock[0], w.iced[0], w.room()]).toEqual([5, 5, 0]);
    w.food = 40;
    stand(w, MOUTH.x, MOUTH.y);
    press(w, Btn.Interact);
    expect([w.stock[0], w.iced[0], w.room()]).toEqual([4 + LARDER.warms, 5 - LARDER.warms, 1]);
  });

  it('se derrite solo, aunque nadie haga nada', () => {
    const { w, hunger } = gorged([10, 0, 0]);
    hunger.dx = sec(60);
    wait(w, LARDER.melts * 2);
    expect(w.iced[0]).toBeLessThanOrEqual(3);
  });

  it('lo que sigue helado cuando vuelve a aspirar se lo come, y con eso se cura', () => {
    const { w, hunger } = facing('crave', 7);
    Object.assign(w, { stock: [4, 0, 0], iced: [4, 0, 0] });
    hunger.hp = 0.15 * hunger.maxHp;
    const { hp } = hunger;
    until(w, hunger, 'gorge', 3);
    expect(hunger.hp).toBeGreaterThan(hp);
    expect(total(w.stock) + total(w.iced)).toBe(4);
  });

  it('pero nunca recupera lo que perdió antes de su último paso', () => {
    const { w, hunger } = facing('crave', 7);
    w.iced = [10, 0, 0];
    hunger.hp = HUNGER.steps[6] * hunger.maxHp - 1;
    until(w, hunger, 'gorge', 3);
    expect(hunger.hp).toBeCloseTo(HUNGER.steps[6] * hunger.maxHp);
  });

  it('una llamarada lo hace soltar lo que aspiraba', () => {
    const { w, hunger } = facing('crave', 6);
    w.stock = [8, 0, 0];
    w.hurtEnemy(hunger, 20, 1, 0, 0, 0);
    expect(hunger.state).toBe('retch');
    until(w, hunger, 'starve', 4);
    expect(w.stock).toEqual([8, 0, 0]);
  });
});

describe('nadie la tiene quieta para siempre', () => {
  it('con todos lejos y nada plantado, no los espera: va al corazón', () => {
    const { w, hunger } = facing('walk');
    Object.assign(hunger, { cooldown: 0, dx: 0 });
    const blows = new Set<string>();
    for (let i = 0; i < sec(8); i++) {
      stand(w, 260, 60);
      live(w);
      blows.add(hunger.state);
    }
    expect(blows).toContain('bite');
    expect(blows).not.toContain('inhale');
  });

  it('con alguien siempre a su lado, sigue mordiendo el corazón', () => {
    for (const [state, lost, blows] of [
      ['walk', 0, ['stomp', 'bite']],
      ['starve', 6, ['crash', 'gnash']],
    ] as const) {
      const { w, hunger } = facing(state, lost);
      Object.assign(hunger, { x: 0, y: -20, cooldown: 0 });
      const done = new Set<string>();
      for (let i = 0; i < sec(20); i++) {
        stand(w, hunger.x + 45, hunger.y);
        live(w);
        done.add(hunger.state);
      }
      expect([...done]).toEqual(expect.arrayContaining([...blows]));
    }
  });

  it('pasada la noche, cada mordisco es mayor que el anterior', () => {
    const { w, hunger } = facing('gape');
    const bite = (): number => {
      Object.assign(hunger, { state: 'gape', age: states.gape.ticks, x: 0, y: 0 });
      Object.assign(w, { beastHp: 200, food: 50, enemies: [hunger] });
      stand(w, 240, 0);
      w.step();
      return 200 - w.beastHp;
    };
    const first = bite();
    w.clock = NIGHT_TICKS;
    w.overtime = HUNGER.rages;
    expect(bite() / first).toBeCloseTo(2, 1);
    w.overtime = 2 * HUNGER.rages;
    expect(bite() / first).toBeCloseTo(5, 1);
  });

  it('sus golpes en el suelo aplastan a las plantas despiertas', () => {
    const { w, hunger } = facing('rear');
    const ally = w.spawnEnemy(EnemyKind.Pumpkin, hunger.x + 40, hunger.y)!;
    hunger.age = states.rear.ticks!;
    const before = ally.hp;
    w.step();
    expect(ally.hp).toBeLessThan(before);
  });

  it('su frío no distingue: al morder el corazón caen también las garrapatas que estaban en él', () => {
    const { w, hunger } = facing('gape');
    Object.assign(hunger, { x: 0, y: -30, age: states.gape.ticks });
    const tick = w.spawnEnemy(EnemyKind.Tick, 20, 0)!;
    const far = w.spawnEnemy(EnemyKind.Tick, 200, 0)!;
    w.step();
    expect(w.enemies).not.toContain(tick);
    expect(far.hp).toBe(far.maxHp);
  });

  it('en el camino, ni hiela ni queda hielo', () => {
    const { w } = facing('walk');
    w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[1], vx: 0, vy: 0, life: 5, damage: 1, hits: 1 });
    w.leg = Leg.Road;
    wait(w, 8);
    expect(w.plots[1].frozen).toBe(false);
  });
});

it('todo golpe suyo avisa al menos un segundo antes, y se llega a salir andando', () => {
  for (const state of ['rear', 'loom', 'lash'] as const) {
    const ticks = states[state].ticks!;
    expect(ticks).toBeGreaterThanOrEqual(sec(1));
    const { w, hunger } = facing(state, state === 'rear' ? 0 : state === 'loom' ? 3 : 6);
    stand(w, hunger.x + HUNGER.comes, hunger.y);
    const me = w.players.get(0)!;
    for (let i = 0; i <= ticks; i++) {
      me.mover.x += (PLAYER.speed / 30) * (i < 8 ? 0 : 1);
      w.beastHp = BEAST.hp;
      w.step();
    }
    expect(hypot(me.mover.x - hunger.x, me.mover.y - hunger.y)).toBeGreaterThan(HUNGER.slam);
    expect(me.hp).toBe(PLAYER.hp);
  }
});
