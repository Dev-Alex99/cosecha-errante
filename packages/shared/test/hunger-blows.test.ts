import { describe, expect, it } from 'vitest';

import {
  BEAST,
  BOMB,
  Boon,
  Btn,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  FROST,
  HUNGER,
  LANTERNS,
  Leg,
  NIGHT_TICKS,
  PLAYER,
  PLOTS,
  Shot,
  Stage,
  sec,
} from '../src/index.ts';
import { lushest } from '../src/content/minds/hunger-ice.ts';
import { hypot } from '../src/hypot.ts';
import { facing, hungerOf, plant, press, stand, states, until, wait } from './hunger-scene.ts';
import { live } from './queen-scene.ts';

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

  it('golpea también a las plantas despiertas que se le acercan, y solo a esas', () => {
    for (const [away, blow] of [
      [HUNGER.near - 10, 'rear'],
      [HUNGER.near + 60, 'gape'],
    ] as const) {
      const { w, hunger } = facing('walk');
      Object.assign(hunger, { x: 0, y: -20, cooldown: 0 });
      stand(w, 260, 60);
      const ally = w.spawnEnemy(EnemyKind.Pumpkin, 0, 0)!;
      Object.assign(ally, { x: hunger.x, y: hunger.y - away });
      w.step();
      expect(hunger.state).toBe(blow);
    }
  });

  it('de camino al corazón golpea a quien la acosa, una vez tras otra', () => {
    const { w, hunger } = facing('walk');
    Object.assign(hunger, { x: 0, y: -160, cooldown: 0, dy: 1 });
    stand(w, 40, -160);
    w.step();
    expect(hunger.state).toBe('rear');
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

  it('entre golpe y golpe deja tiempo para contestar: tres segundos tras uno al suelo y dos tras un mordisco', () => {
    for (const [state, lost, x, warns] of [
      ['rear', 0, 40, ['rear', 'gape']],
      ['lash', 6, 40, ['lash', 'maw']],
      ['gape', 0, 260, ['rear', 'gape']],
      ['maw', 6, 260, ['lash', 'maw']],
    ] as const) {
      const { w, hunger } = facing(state, lost);
      Object.assign(hunger, { x: 0, y: -20, cooldown: 0, age: states[state].ticks });
      live(w);
      let waited = 0;
      for (; !(warns as readonly string[]).includes(hunger.state) && waited < sec(9); waited++) {
        stand(w, x, 60);
        live(w);
      }
      expect(Math.round(waited / sec(1))).toBe(x < 100 ? 3 : 2);
    }
  });

  it('su golpe quita vida a quien sigue cerca, y ni se la empuja ni se la aparta', () => {
    const { w, hunger } = facing('rear');
    stand(w, hunger.x + HUNGER.slam - 4, hunger.y);
    hunger.age = states.rear.ticks!;
    w.step();
    expect(w.players.get(0)!.hp).toBe(PLAYER.hp - ENEMIES[EnemyKind.WhiteHunger].damage);
    const { x, y } = hunger;
    w.hurtEnemy(hunger, 10, 1, 0, 900, 0);
    wait(w, 5);
    expect([hunger.x, hunger.y]).toEqual([x, y]);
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

describe('al perder una parte de su vida', () => {
  it('se le caen cultivos, más cuanta más gente hay', () => {
    const fallen = [1, 2, 3, 4].map((players) => {
      const { w, hunger } = facing('walk', 0, players);
      w.pickups = [];
      w.hurtEnemy(hunger, 1e6, 1, 0, 0, 0);
      return w.pickups.reduce((sum, { lives }) => sum + lives.length, 0);
    });
    expect(fallen).toEqual([...HUNGER.drops]);
  });

  it('se apaga, y lo que iba a helar ya no se hiela', () => {
    const { w, hunger } = facing('walk');
    plant(w, 1, Stage.Ripe);
    w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[1], vx: 0, vy: 0, life: 5, damage: 1, hits: 1 });
    hunger.burn = sec(3);
    w.hurtEnemy(hunger, 1e6, 1, 0, 0, 0);
    expect(hunger.burn).toBe(0);
    wait(w, 8);
    expect(w.plots[1].frozen).toBe(false);
  });
});

it('cada golpe de sus pezuñas dice que es suyo: ni de la Reina ni de una calabaza', () => {
  for (const [warns, lost] of [
    ['rear', 0],
    ['loom', 3],
    ['lash', 6],
  ] as const) {
    const { w, hunger } = facing(warns, lost);
    const slams: number[] = [];
    for (let i = 0; i < states[warns].ticks! + 3; i++) {
      live(w);
      slams.push(...w.events.filter(({ type }) => type === Ev.Slam).map(({ a }) => a));
    }
    expect({ warns, slams, left: hunger.state !== warns }).toEqual({ warns, slams: [2], left: true });
  }
});

describe('desde la nieve', () => {
  it('después de cada golpe vuelve a ella, y no a pelear', () => {
    for (const [state, blow] of [
      ['loom', 'rake'],
      ['lurk', 'snap'],
    ] as const) {
      const { w, hunger } = facing(state, 3);
      until(w, hunger, blow, 2);
      until(w, hunger, 'fade', 2);
      until(w, hunger, 'stalk', 2);
      expect(hunger.dy).toBe(state === 'loom' ? 0 : 1);
    }
  });

  it('solo va a por quien está en pie: a quien cae o se va lo deja, y muerde el corazón', () => {
    for (const lost of [{ downed: true }, { absent: true }]) {
      const { w, hunger } = facing('stalk', 3, 2);
      Object.assign(hunger, { dy: 2, cooldown: 0, x: 60, y: -60 });
      Object.assign(w.players.get(1)!, lost);
      for (const id of [0, 1]) stand(w, 200, 200, id);
      w.dimmed = LANTERNS.map((_, i) => i);
      w.step();
      expect(hunger.dy).toBe(0);
      // And the next one that it goes for is never that one.
      const next = new Set<number>();
      for (let i = 0; i < 30; i++) {
        Object.assign(hunger, { state: 'lurk', age: states.lurk.ticks });
        w.beastHp = BEAST.hp;
        w.step();
        next.add(hunger.dy);
      }
      expect([...next]).toEqual([1]);
    }
  });

  it('entre un golpe y el siguiente se queda escondida, aunque ya haya llegado', () => {
    const { w, hunger } = facing('stalk', 3);
    Object.assign(hunger, { dy: 0, x: 0, y: -20, cooldown: sec(1) });
    w.dimmed = LANTERNS.map((_, i) => i);
    stand(w, 260, 60);
    wait(w, sec(1) - 2);
    expect(hunger.state).toBe('stalk');
    until(w, hunger, 'lurk', 1);
  });

  it('un farol apagado no frena a nadie', () => {
    const goes = (dimmed: readonly number[]): number => {
      const { w } = facing('walk');
      w.boons = [Boon.LiveLanterns];
      w.dimmed = dimmed;
      const tick = w.spawnEnemy(EnemyKind.Tick, LANTERNS[2].x, LANTERNS[2].y)!;
      wait(w, 10);
      return hypot(tick.x - LANTERNS[2].x, tick.y - LANTERNS[2].y);
    };
    expect(goes([2])).toBeGreaterThan(goes([]));
  });

  it('un farol tarda un momento en descubrirla, así que nunca se la ve y se la pierde a la vez', () => {
    const { w, hunger } = facing('stalk', 3);
    Object.assign(hunger, LANTERNS[0]);
    w.step();
    expect(hunger.state).toBe('stalk');
    for (let i = 0; i < sec(1) && hunger.state === 'stalk'; i++) {
      Object.assign(hunger, LANTERNS[0]);
      w.step();
    }
    expect(hunger.state).toBe('bared');
  });

  it('al descubierto, las plantas despiertas le hacen la mitad más', () => {
    const taken = (['walk', 'bared'] as const).map((state) => {
      const { w, hunger } = facing(state);
      const { hp } = hunger;
      w.trample(hunger, 10, 1, 0, 0);
      return hp - hunger.hp;
    });
    expect(taken[1] / taken[0]).toBeCloseTo(1.5);
  });
});

it('de dos bancales mira al que tiene más que helar: ni lo helado ni lo que ya va a helarse cuenta', () => {
  const { w } = facing('walk');
  for (const plot of [0, 1, 2, 3]) plant(w, plot, Stage.Growing);
  const bed = (): number =>
    PLOTS.findIndex(({ x, y }) => x === lushest(w, { x: 0, y: 0 })?.x && y === lushest(w, { x: 0, y: 0 })?.y);
  expect(bed()).toBe(1);
  for (const plot of [0, 1]) w.plots[plot].frozen = true;
  plant(w, 4, Stage.Growing);
  expect(bed()).toBe(4);
  w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[4], vx: 0, vy: 0, life: 50, damage: 1, hits: 1 });
  expect(bed()).toBe(1);
});

it('lo maduro cuenta por dos, y entre dos bancales iguales va al que tiene más cerca', () => {
  const { w } = facing('walk');
  const bed = ({ x, y }: { x: number; y: number }): number => {
    const at = lushest(w, { x, y });
    return PLOTS.findIndex((plot) => plot.x === at?.x && plot.y === at.y);
  };
  plant(w, 0, Stage.Growing);
  plant(w, 3, Stage.Growing);
  expect([bed(PLOTS[1]), bed(PLOTS[4])]).toEqual([1, 4]);
  plant(w, 0, Stage.Ripe);
  expect([bed(PLOTS[1]), bed(PLOTS[4])]).toEqual([1, 1]);
  plant(w, 4, Stage.Growing);
  expect([bed(PLOTS[1]), bed(PLOTS[4])]).toEqual([1, 4]);
});

it('con algo plantado lejos, anda hasta tenerlo a tiro antes de soplar', () => {
  const { w, hunger } = facing('walk');
  plant(w, 0, Stage.Ripe);
  Object.assign(hunger, { x: PLOTS[1].x + HUNGER.blows + 30, y: PLOTS[1].y, dx: 0 });
  w.step();
  expect(hunger.state).toBe('walk');
  until(w, hunger, 'inhale', 4);
  expect(hypot(hunger.x - PLOTS[1].x, hunger.y - PLOTS[1].y)).toBeLessThanOrEqual(HUNGER.blows);
});

it('en cada fase quita vida a la bestia, y a quien tiene cerca', () => {
  for (const [state, lost] of [
    ['gape', 0],
    ['lurk', 3],
    ['maw', 6],
  ] as const) {
    const { w, hunger } = facing(state, lost);
    stand(w, 260, 60);
    Object.assign(hunger, { x: 0, y: -20, age: states[state].ticks });
    Object.assign(w, { beastHp: 200, food: 50 });
    w.step();
    expect(200 - w.beastHp).toBeCloseTo(HUNGER.bite, 1);
  }
  for (const [state, lost] of [
    ['rear', 0],
    ['loom', 3],
    ['lash', 6],
  ] as const) {
    const { w, hunger } = facing(state, lost);
    stand(w, hunger.x + 30, hunger.y);
    hunger.age = states[state].ticks!;
    w.step();
    expect(w.players.get(0)!.hp).toBeLessThan(PLAYER.hp);
  }
});

it('el fuego, que no es un golpe, también le hace perder una parte de su vida', () => {
  const { w, hunger } = facing('walk');
  hunger.hp = HUNGER.steps[0] * hunger.maxHp + 0.5;
  hunger.burn = sec(6);
  until(w, hunger, 'crack', 6);
  expect(hunger.brood).toBe(1);
});

it('andando, arder no la detiene', () => {
  const { w, hunger } = facing('walk');
  hunger.burn = sec(1);
  w.step();
  expect(hunger.state).toBe('walk');
});

it.each([
  ['un chile', Crop.Chili],
  ['una calabaza', Crop.Pumpkin],
] as const)('%s de verdad le corta el aliento, y el bancal se salva', (_, crop) => {
  const { w, hunger } = facing('walk');
  hunger.dx = 0;
  plant(w, 1, Stage.Ripe);
  until(w, hunger, 'inhale');
  stand(w, hunger.x + 40, hunger.y);
  w.stock[crop] = 1;
  expect(w.projectiles.map(({ kind }) => kind)).toEqual([Shot.Frost]);
  press(w, Btn.Use, crop, hunger);
  until(w, hunger, 'choke', 1.5);
  // Even in that same tick.
  expect(w.projectiles.filter(({ kind }) => kind === Shot.Frost)).toEqual([]);
  wait(w, FROST.warns);
  expect(w.plots[1]).toMatchObject({ stage: Stage.Ripe, frozen: false });
});

it('aspirar el almacén hiela también un bancal, y el mismo golpe corta las dos cosas', () => {
  const [cut, whole] = [true, false].map((shoots) => {
    const { w, hunger } = facing('crave', 6);
    plant(w, 1, Stage.Ripe);
    w.stock.fill(9);
    w.step();
    expect(w.projectiles.map(({ kind, life }) => [kind, life])).toEqual([[Shot.Frost, FROST.warns]]);
    stand(w, hunger.x + 40, hunger.y);
    if (shoots) press(w, Btn.Use, Crop.Pumpkin, hunger);
    until(w, hunger, shoots ? 'retch' : 'gorge', 3);
    wait(w, 3);
    return { frozen: w.plots[1].frozen, iced: w.iced.some((n) => n > 0) };
  });
  expect([cut, whole]).toEqual([
    { frozen: false, iced: false },
    { frozen: true, iced: true },
  ]);
});

it('si la mata un disparo, su escarcha se va con ella en ese mismo tick', () => {
  const { w, hunger } = facing('starve', 8);
  hunger.hp = 1;
  w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[1], vx: 0, vy: 0, life: 50, damage: 1, hits: 1 });
  w.launch({ kind: Shot.Pebble, owner: 0, x: hunger.x, y: hunger.y, vx: 1, vy: 0, life: 9, damage: 20, hits: 1 });
  w.step();
  expect(hungerOf(w)).toBeUndefined();
  expect(w.projectiles).toEqual([]);
});

it('lo que alguien dispara en el tick en que se lo cortan sigue su camino', () => {
  const { w, hunger } = facing('inhale');
  const shot = { owner: 0, vx: 0, vy: 0, damage: 1, hits: 1 };
  w.launch({ ...shot, kind: Shot.Frost, owner: 255, ...PLOTS[1], life: 50 });
  w.launch({ ...shot, kind: Shot.Bomb, x: hunger.x, y: hunger.y, life: 1, damage: 30, radius: BOMB.radius });
  w.launch({ ...shot, kind: Shot.Bomb, x: 200, y: 90, life: 1, radius: BOMB.radius });
  w.launch({ ...shot, kind: Shot.Kernel, x: 200, y: 100, vx: 1, life: 50 });
  const emit = w.emit.bind(w);
  // Each pumpkin that bursts throws something.
  w.emit = (type, ...rest) => {
    if (type === Ev.Boom) w.launch({ ...shot, kind: Shot.Kernel, x: -200, y: 100, vx: 1, life: 50 });
    emit(type, ...rest);
  };
  w.step();
  expect(hunger.state).toBe('choke');
  expect(w.projectiles.map(({ kind, x }) => [kind, Math.sign(x)])).toEqual([
    [Shot.Kernel, 1],
    [Shot.Kernel, -1],
    [Shot.Kernel, -1],
  ]);
});

it('cortarle el aliento no se lleva los disparos de nadie', () => {
  const { w, hunger } = facing('inhale');
  w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[1], vx: 0, vy: 0, life: 50, damage: 1, hits: 1 });
  w.launch({ kind: Shot.Kernel, owner: 0, x: 200, y: 100, vx: 1, vy: 0, life: 50, damage: 1, hits: 1 });
  w.hurtEnemy(hunger, 30, 1, 0, 0, 0);
  expect(w.projectiles.map(({ kind }) => kind)).toEqual([Shot.Kernel]);
});

it('lo que hiela solo hace daño a quien está dentro', () => {
  const { w } = facing('walk', 0, 2);
  stand(w, PLOTS[1].x, PLOTS[1].y);
  stand(w, PLOTS[1].x + 60, PLOTS[1].y, 1);
  w.launch({ kind: Shot.Frost, owner: 255, ...PLOTS[1], vx: 0, vy: 0, life: 1, damage: 14, hits: 1 });
  for (let i = 0; i < 3; i++) w.step();
  expect([0, 1].map((id) => w.players.get(id)!.hp < PLAYER.hp)).toEqual([true, false]);
});

it('vuelve a aspirar el almacén cada once segundos', () => {
  const { w, hunger } = facing('crave', 6);
  until(w, hunger, 'gorge', 3);
  let waited = 0;
  while (hunger.state !== 'crave' && waited < sec(20)) {
    stand(w, 260, 60);
    w.beastHp = BEAST.hp;
    live(w);
    waited++;
  }
  // Whatever it is doing then, it ends it first.
  expect(waited).toBeGreaterThanOrEqual(HUNGER.craves - 1);
  expect(waited).toBeLessThan(HUNGER.craves + sec(2));
});
