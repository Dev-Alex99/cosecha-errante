import { describe, expect, it } from 'vitest';

import {
  Biome,
  Btn,
  CROPS,
  Crop,
  Deed,
  EnemyKind,
  FROST,
  HUNGER,
  LANTERNS,
  LARDER,
  MOUTH,
  PLAYER,
  PLOTS,
  Shot,
  Stage,
  choreAt,
  reachOf,
  runState,
  sec,
  type Enemy,
  type World,
  storeOf,
} from '../src/index.ts';
import { facing, hungerOf, plant, press, stand, states, total, until, wait } from './hunger-scene.ts';
import { live, waiting } from './queen-scene.ts';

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

  it.each([
    [0, 'walk'],
    [4, 'bared'],
    [8, 'starve'],
  ] as const)(
    'con %i partes perdidas, las plantas gastan la siguiente, pero solo un disparo la arranca',
    (lost, state) => {
      const { w, hunger } = facing(state, lost);
      const left = [...HUNGER.steps, 0][lost] * hunger.maxHp;
      for (let i = 0; i < 100; i++) w.trample(hunger, 40, 1, 0, 0);
      expect([hunger.brood, hunger.state]).toEqual([lost, state]);
      expect(hunger.hp - left).toBeGreaterThan(0);
      expect(hunger.hp - left).toBeLessThan(2);
      w.hurtEnemy(hunger, 5, 1, 0, 0, 0);
      expect(lost === 8 ? hunger.hp <= 0 : hunger.brood === lost + 1).toBe(true);
    },
  );

  it('su pelaje resta lo mismo haga lo que haga, menos en la nieve, al descubierto y mientras se rehace', () => {
    const taken = Object.keys(states).map((state) => {
      const { w, hunger } = facing(state);
      const { hp } = hunger;
      w.hurtEnemy(hunger, 10, 1, 0, 0, 0);
      return [state, hp - hunger.hp] as const;
    });
    const those = (n: number): string[] => taken.flatMap(([state, life]) => (life === n ? state : []));
    expect(those(0)).toEqual(['climb', 'crack', 'scatter', 'stalk', 'gust', 'hollow']);
    expect(those(10)).toEqual(['choke', 'bared', 'retch']);
    expect(those(7)).toHaveLength(taken.length - 9);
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
    Object.assign(w, { stock: storeOf(2, 1, 1), iced: storeOf(3, 0, 1), dimmed: [2, 5] });
    w.plots[4].frozen = true;
    w.hurtEnemy(hunger, 1e6, 1, 0, 0, 0);
    expect([w.stock, w.iced, w.dimmed]).toEqual([storeOf(5, 1, 2), storeOf(), []]);
    expect(w.plots.some(({ frozen }) => frozen)).toBe(false);
  });

  it('y deja una unidad de cada cultivo', () => {
    const { w, hunger } = facing('starve', 8);
    w.pickups = [];
    w.killEnemy(hunger);
    const left = w.seeds.map((crop) => w.pickups.filter((heap) => heap.crop === crop).flatMap(({ lives }) => lives));
    expect(left.map(({ length }) => length)).toEqual([1, 1, 1]);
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
      expect(choreAt(w, w.village, PLOTS[1].x, PLOTS[1].y, Crop.Corn)).toEqual({
        deed: Deed.Water,
        crop: Crop.Corn,
        plot: 1,
      });
      const stock = [...w.stock];
      press(w, Btn.Interact);
      expect(w.plots[1]).toMatchObject({ stage, t, frozen: false });
      expect(w.stock).toEqual(stock);
    }
  });

  it('con un pozo suelta también lo helado de al lado, y lo seco de al lado se queda seco', () => {
    const { w } = facing('walk');
    const reach = (frozen: readonly number[], plot: number): number[] => {
      for (let i = 0; i < 4; i++) {
        plant(w, i, Stage.Dry);
        w.plots[i].frozen = frozen.includes(i);
      }
      return reachOf(w, { deed: Deed.Water, crop: Crop.Corn, plot }, { spill: 1 }).toSorted((a, b) => a - b);
    };
    expect(reach([1, 2, 3], 1)).toEqual([1, 2]);
    expect(reach([1, 2, 3], 2)).toEqual([1, 2]);
    expect(reach([1], 0)).toEqual([0]);
  });

  it('lo que se cosecha y ya no cabe, porque hay hielo en el almacén, cae al suelo', () => {
    const { w } = facing('walk');
    plant(w, 1, Stage.Ripe);
    Object.assign(w, { stock: storeOf(0, 0, 0), iced: storeOf(w.shell().barn - 1, 0, 0), pickups: [] });
    stand(w, PLOTS[1].x, PLOTS[1].y);
    press(w, Btn.Interact);
    expect(w.stock[Crop.Corn]).toBe(1);
    expect(w.pickups.length).toBeGreaterThan(0);
  });

  it('una llamarada suelta todo lo que alcanza, y nada de lo que tiene detrás', () => {
    const { w } = facing('walk');
    for (const i of [0, 1, 2, 6]) w.plots[i].frozen = true;
    stand(w, PLOTS[0].x - 30, PLOTS[0].y);
    w.stock[Crop.Chili] = 1;
    press(w, Btn.Use, Crop.Chili, PLOTS[2]);
    expect([0, 1, 2, 6].map((i) => w.plots[i].frozen)).toEqual([false, false, false, true]);
  });

  it('y no llega más lejos por mucho que haya delante', () => {
    const { w } = facing('walk');
    const far = PLOTS.slice(0, w.plots.length).findIndex(({ x, y }) => y === PLOTS[0].y && x - PLOTS[0].x > 160);
    for (const i of [0, far]) w.plots[i].frozen = true;
    stand(w, PLOTS[0].x - 30, PLOTS[0].y);
    w.stock[Crop.Chili] = 1;
    press(w, Btn.Use, Crop.Chili, PLOTS[far]);
    expect([0, far].map((i) => w.plots[i].frozen)).toEqual([false, true]);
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
    Object.assign(w, { stock: storeOf(4, 0, 0), iced: storeOf(4, 0, 0) });
    hunger.hp = 0.15 * hunger.maxHp;
    const { hp } = hunger;
    until(w, hunger, 'gorge', 3);
    expect(hunger.hp).toBeGreaterThan(hp);
    expect(total(w.stock) + total(w.iced)).toBe(4);
  });

  it('pero nunca recupera lo que perdió antes de su último paso', () => {
    const { w, hunger } = facing('crave', 7);
    w.iced = storeOf(10, 0, 0);
    hunger.hp = HUNGER.steps[6] * hunger.maxHp - 1;
    until(w, hunger, 'gorge', 3);
    expect(hunger.hp).toBeCloseTo(HUNGER.steps[6] * hunger.maxHp);
  });

  it('al aspirar el almacén avisa además de qué bancal va a helar', () => {
    const { w, hunger } = facing('crave', 6);
    plant(w, 4, Stage.Ripe);
    until(w, hunger, 'gorge', 3);
    expect(w.projectiles.filter(({ kind }) => kind === Shot.Frost)).toHaveLength(1);
  });

  it('una llamarada lo hace soltar lo que aspiraba', () => {
    const { w, hunger } = facing('crave', 6);
    w.stock = storeOf(8, 0, 0);
    w.hurtEnemy(hunger, 20, 1, 0, 0, 0);
    expect(hunger.state).toBe('retch');
    until(w, hunger, 'starve', 4);
    expect(w.stock).toEqual(storeOf(8));
  });
});
