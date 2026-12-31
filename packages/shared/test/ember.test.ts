import { describe, expect, it } from 'vitest';

import {
  Biome,
  CROPS,
  Crop,
  Difficulty,
  EMBER,
  ENEMIES,
  EnemyKind,
  LAST_NIGHT,
  LAVA,
  Leg,
  NIGHT_TICKS,
  PLAYER,
  PLOTS,
  Phase,
  STAYS,
  STRETCHES,
  LANDINGS,
  Shot,
  Stage,
  isGrown,
  sec,
  type Enemy,
  type World,
} from '../src/index.ts';
import { callLava } from '../src/content/minds/ember-lava.ts';
import { hypot } from '../src/hypot.ts';
import { live, waiting } from './queen-scene.ts';

const KIND = EnemyKind.EmberColossus,
  DEF = ENEMIES[KIND];
const emberOf = (w: World): Enemy => w.enemies.find(({ kind }) => kind === KIND)!;

/** Alone with it, already up there, after it has lost some parts of its life. */
function facing(state: string, lost = 0, players = 1): { w: World; ember: Enemy } {
  const w = waiting(players);
  w.biome = Biome.Volcano;
  live(w);
  const ember = emberOf(w);
  w.enemies = [ember];
  w['wave'].budget = 0;
  const hp = ember.maxHp * (lost > 0 ? EMBER.steps[lost - 1] : 1);
  Object.assign(ember, { x: 0, y: -60, state, age: 0, brood: lost, hp, cooldown: sec(30), dx: sec(30) });
  return { w, ember };
}
const stand = (w: World, x: number, y: number, id = 0): void => void Object.assign(w.players.get(id)!.mover, { x, y });
/** Until it does that, with nobody else around. It says what it has done on the way. */
function until(w: World, ember: Enemy, state: string, seconds = 20): string[] {
  const done = [ember.state];
  for (let i = 0; i < sec(seconds) && ember.state !== state; i++) {
    live(w);
    if (done.at(-1) !== ember.state) done.push(ember.state);
  }
  expect(ember.state).toBe(state);
  return done;
}
const plant = (w: World, plot: number, stage: number, t = 0): void =>
  void (w.plots[plot] = {
    stage: stage as 0,
    crop: Crop.Corn,
    t,
    patience: 1,
    compost: false,
    wild: false,
    frozen: false,
  });
const awakened = (w: World): Enemy[] => w.enemies.filter((e) => w.defOf(e).family === 'awakened');

describe('el Rescoldo guarda el paso del volcán', () => {
  it('viene allí, y en ningún otro bioma', () => {
    for (const biome of Object.values(Biome)) {
      const w = waiting();
      w.biome = biome;
      live(w);
      expect(emberOf(w) !== undefined).toBe(biome === Biome.Volcano);
    }
  });

  it('con más vida cuantos más son', () => {
    const lives = [1, 2, 3, 4].map((players) => {
      const w = waiting(players);
      w.biome = Biome.Volcano;
      live(w);
      return emberOf(w).maxHp;
    });
    expect(lives).toEqual(lives.toSorted((a, b) => a - b));
    expect(lives[3] / lives[0]).toBeGreaterThan(2);
  });

  it('en la tercera etapa se aviva antes, y su vida cuenta con que después vuelve la Reina', () => {
    for (const difficulty of [Difficulty.Normal, Difficulty.Hard])
      for (const players of [1, 2, 3, 4]) {
        const [second, third] = [1, 2].map((stretch) => {
          const w = waiting(players, difficulty);
          Object.assign(w, { biome: Biome.Volcano, stretch });
          live(w);
          const { maxHp } = emberOf(w);
          w.clock = NIGHT_TICKS - 1;
          for (let i = 0; i < 10; i++) live(w);
          return { maxHp, overtime: w.overtime };
        });
        const { later, beforeHer } = LAST_NIGHT;
        expect(third.maxHp / second.maxHp).toBeCloseTo(
          later[difficulty][players - 1] * beforeHer[difficulty][players - 1],
        );
        expect(second.overtime).toBe(10);
        expect(third.overtime).toBeCloseTo(10 * LAST_NIGHT.angrier[difficulty][players - 1]);
      }
  });

  it('de un solo golpe nunca pierde más que una parte de su vida, ni ardiendo', () => {
    for (const [lost, state] of [
      [0, 'glow'],
      [3, 'flow'],
      [6, 'burn'],
    ] as const) {
      const { w, ember } = facing(state, lost);
      w.hurtEnemy(ember, 1e6, 1, 0, 0, 0);
      expect(ember.hp).toBeCloseTo(EMBER.steps[lost] * ember.maxHp);
      expect(ember.brood).toBe(lost + 1);
    }
    const { w, ember } = facing('burn', 8);
    w.hurtEnemy(ember, 1e6, 1, 0, 0, 0);
    expect(ember.hp).toBe(0);
    live(w);
    expect(emberOf(w)).toBeUndefined();
  });
});

describe('la coraza', () => {
  it('fría no deja pasar nada, y al rojo sí', () => {
    const { w, ember } = facing('walk');
    w.hurtEnemy(ember, 80, 1, 0, 0, 0);
    expect(ember.hp).toBe(ember.maxHp);
    ember.burn = sec(1);
    live(w);
    expect(ember.state).toBe('glow');
    const { hp } = ember;
    w.hurtEnemy(ember, 5, 1, 0, 0, 0);
    expect(ember.hp).toBeCloseTo(hp - 5);
  });

  it('al rojo, un golpe de calabaza arranca una placa entera, y uno flojo no', () => {
    const { w, ember } = facing('glow');
    w.hurtEnemy(ember, EMBER.cracks - 1, 1, 0, 0, 0);
    expect(ember.state).toBe('glow');
    w.hurtEnemy(ember, EMBER.cracks, 1, 0, 0, 0);
    expect([ember.state, ember.brood]).toEqual(['crack', 1]);
    expect(ember.hp).toBeCloseTo(EMBER.steps[0] * ember.maxHp);
  });

  it('se enfría sola, y el chile la vuelve a poner al rojo desde el principio', () => {
    const { w, ember } = facing('glow');
    for (let i = 0; i < sec(2); i++) live(w);
    ember.burn = sec(1);
    live(w);
    expect(ember.age).toBeLessThan(2);
    expect(until(w, ember, 'walk', 5)).toEqual(['glow', 'walk']);
    expect(until(w, ember, 'walk', 1)).toEqual(['walk']);
  });

  it('sin chile, se abre un poco tras cada golpe suyo', () => {
    for (const state of ['slam', 'bite']) {
      const { w, ember } = facing(state);
      w.hurtEnemy(ember, 60, 1, 0, 0, 0);
      expect(ember.hp).toBeGreaterThan(EMBER.steps[0] * ember.maxHp);
      expect(ember.hp).toBeLessThan(ember.maxHp);
    }
  });

  it('las plantas despiertas le hacen lo mismo fría que al rojo, y más con el corazón al aire', () => {
    const lost = (['walk', 'glow', 'burn'] as const).map((state) => {
      const { w, ember } = facing(state, state === 'burn' ? 6 : 0);
      const before = ember.hp;
      w.trample(ember, 20, 1, 0, 0);
      return before - ember.hp;
    });
    expect(lost[0]).toBeCloseTo(20);
    expect(lost[1]).toBeCloseTo(20);
    expect(lost[2]).toBeGreaterThan(30);
  });

  it('sin la costra, las plantas gastan cada parte de su vida, pero solo un disparo la arranca', () => {
    const stomp = (w: World, ember: Enemy): void => {
      for (let i = 0; i < 200; i++) w.trample(ember, 40, 1, 0, 0);
    };
    const crust = facing('walk');
    crust.w.trample(crust.ember, 1e6, 1, 0, 0);
    expect(crust.ember.brood).toBe(1);
    for (const [lost, state, next] of [
      [3, 'flow', 0.66],
      [6, 'burn', 0.27],
      [8, 'burn', 0],
    ] as const) {
      const { w, ember } = facing(state, lost);
      stomp(w, ember);
      expect(ember.brood).toBe(lost);
      expect(ember.hp - next * ember.maxHp).toBeCloseTo(1);
      // Neither does it get life back from more of them.
      const left = (ember.hp -= 0.5);
      w.trample(ember, 40, 1, 0, 0);
      expect(ember.hp).toBeCloseTo(left);
      w.hurtEnemy(ember, 5, 1, 0, 0, 0);
      expect(ember.hp).toBeCloseTo(next * ember.maxHp);
    }
  });

  // Of what each blow of 30 takes: nothing, a part once it has struck, nearly all of it on bare rock, and all of it.
  it.each([
    [0, 0, 'walk raise gape crack'],
    [10, 0, 'slam bite'],
    [30, 0, 'glow'],
    [27, 3, 'flow heave pound pour lunge gnaw'],
    [0, 3, 'stoke'],
    [30, 6, 'burn first second third spent kindle reach clutch'],
  ])('de un golpe de 30 pierde %i con %i partes menos, mientras hace %s', (loses, lost, states) => {
    for (const state of states.split(' ')) {
      const { w, ember } = facing(state, lost);
      // So much life that no part of it comes off.
      ember.maxHp *= 100;
      const hp = (ember.hp = ember.maxHp * (lost > 0 ? EMBER.steps[lost - 1] : 1));
      w.hurtEnemy(ember, 30, 1, 0, 0, 0);
      expect({ state, loses: Math.round(hp - ember.hp) }).toEqual({ state, loses });
    }
  });

  it('cada placa que pierde lo echa hacia atrás, por donde había venido', () => {
    const { w, ember } = facing('glow');
    Object.assign(ember, { x: 48, y: -36 });
    w.hurtEnemy(ember, 80, 1, 0, 0, 0);
    until(w, ember, 'walk', 3);
    const far = hypot(ember.x, ember.y);
    expect(far).toBeGreaterThan(85);
    expect(far).toBeLessThan(120);
    expect(ember.x / far).toBeCloseTo(0.8);
    expect(ember.y / far).toBeCloseTo(-0.6);
  });
});

describe('la lava', () => {
  /** Under the first bed, already called, with the plants of `sow` in it. */
  function called(sow: (w: World) => void): { w: World; ember: Enemy } {
    const { w, ember } = facing('flow', 3);
    stand(w, 200, 0);
    sow(w);
    Object.assign(ember, { x: PLOTS[1].x, y: PLOTS[1].y - EMBER.behind, dx: 1 });
    until(w, ember, 'pour', 3);
    return { w, ember };
  }
  const pools = (w: World, kind: number) => w.projectiles.filter((s) => s.kind === kind);

  it('avisa antes de salir, y lo que se cosecha a tiempo se salva', () => {
    const { w } = called((w) => plant(w, 1, Stage.Ripe));
    expect(pools(w, Shot.Swell)).toHaveLength(1);
    expect(LAVA.warns).toBeGreaterThanOrEqual(sec(2.5));
    for (let i = 0; i < LAVA.warns - 5; i++) live(w);
    expect([w.plots[1].stage, awakened(w).length]).toEqual([Stage.Ripe, 0]);
    w.plots[1].stage = Stage.Empty;
    for (let i = 0; i < 10; i++) live(w);
    expect(pools(w, Shot.Lava)).toHaveLength(1);
    expect(awakened(w)).toEqual([]);
  });

  it('lo que ya ha crecido despierta de golpe, y lo pequeño se quema', () => {
    const { w } = called((w) => {
      plant(w, 0, Stage.Growing, CROPS[Crop.Corn].grow * 0.6);
      plant(w, 1, Stage.Ripe);
      plant(w, 2, Stage.Dry);
      plant(w, 6, Stage.Ripe);
    });
    for (let i = 0; i < LAVA.warns + 2; i++) live(w);
    expect(awakened(w)).toHaveLength(2);
    // The bed that it was not called to stays as it was.
    expect([0, 1, 2, 6].map((i) => w.plots[i].stage)).toEqual([Stage.Empty, Stage.Empty, Stage.Empty, Stage.Ripe]);
  });

  it('va al bancal que más tiene que perder', () => {
    const { w } = called((w) => {
      plant(w, 0, Stage.Dry);
      for (const plot of [6, 7, 8]) plant(w, plot, Stage.Ripe);
    });
    const [swell] = pools(w, Shot.Swell);
    expect([swell.x, swell.y]).toEqual([PLOTS[7].x, PLOTS[7].y]);
  });

  it('quema a quien la pisa, y deja de estar', () => {
    const { w } = called((w) => plant(w, 1, Stage.Ripe));
    const me = w.players.get(0)!;
    for (let i = 0; i < LAVA.warns; i++) live(w);
    w.enemies = [];
    stand(w, PLOTS[1].x, PLOTS[1].y);
    me.hp = PLAYER.hp;
    for (let i = 0; i < 5; i++) w.step();
    expect(me.hp).toBeLessThan(PLAYER.hp);
    for (let i = 0; i < LAVA.lasts; i++) live(w);
    expect(w.projectiles).toEqual([]);
  });

  it('no quema a quien está fuera, ni al lado', () => {
    const { w } = called((w) => plant(w, 1, Stage.Ripe));
    const me = w.players.get(0)!,
      { x, y } = PLOTS[1];
    for (let i = 0; i < LAVA.warns; i++) live(w);
    const [pool] = pools(w, Shot.Lava);
    /** What a tick of the lava costs whoever is that far from its middle. */
    const lost = (dx: number, dy: number): number => {
      stand(w, x + dx, y + dy);
      Object.assign(me, { hp: PLAYER.hp, invuln: 0 });
      STAYS[Shot.Lava]!(w, pool);
      return PLAYER.hp - me.hp;
    };
    expect([lost(LAVA.rx - 1, 0), lost(0, LAVA.ry - 1)]).toEqual([LAVA.damage, LAVA.damage]);
    expect([lost(LAVA.rx + 1, 0), lost(0, LAVA.ry + 1), lost(-200, 0)]).toEqual([0, 0, 0]);
  });

  it('en el camino o perdida la pelea, ya no sale', () => {
    for (const over of [{ leg: Leg.Road }, { phase: Phase.Lost }]) {
      const { w } = called((w) => plant(w, 1, Stage.Ripe));
      Object.assign(w, over);
      for (const swell of pools(w, Shot.Swell)) LANDINGS[Shot.Swell]!(w, swell);
      expect(w.plots[1].stage).toBe(Stage.Ripe);
      expect(pools(w, Shot.Lava)).toEqual([]);
    }
  });

  it('si cae, se van con él la lava y el suelo que ya se hinchaba, y se quedan los disparos del equipo', () => {
    for (const stretch of [1, STRETCHES - 1]) {
      const { w } = called((w) => plant(w, 1, Stage.Ripe));
      w.stretch = stretch;
      callLava(w, { x: 200, y: 60 });
      w.launch({ ...pools(w, Shot.Swell)[0], kind: Shot.Lava, life: LAVA.lasts });
      w.shoot({ kind: Shot.Pebble, angle: 0, speed: 1, life: sec(9), damage: 1 }, 0, -200, 0);
      emberOf(w).hp = 0;
      w.clock = NIGHT_TICKS;
      w.step();
      expect([w.leg === Leg.LastNight && w.phase === Phase.Playing, w.plots[1].stage]).toEqual([false, Stage.Ripe]);
      expect(w.projectiles.map(({ kind }) => kind)).toEqual([Shot.Pebble]);
    }
  });

  it('en la última fase también busca a quien se queda lejos', () => {
    const { w, ember } = facing('burn', 6, 2);
    stand(w, 60, -60, 0);
    stand(w, 200, 60, 1);
    ember.dx = 0;
    until(w, ember, 'kindle', 1);
    until(w, ember, 'burn', 3);
    expect(pools(w, Shot.Swell).map(({ x }) => Math.round(x))).toEqual([200]);
  });
});

describe('el corazón al aire', () => {
  it('encadena tres golpes, y cada uno deja a salvo donde cayeron los otros', () => {
    const [first, second, third] = EMBER.chain;
    const at = (d: number): string[] => {
      const { w, ember } = facing('first', 6);
      stand(w, ember.x + d, ember.y);
      const hit: string[] = [];
      for (let i = 0; i < sec(3) && ember.state !== 'spent'; i++) {
        const { state } = ember,
          me = w.players.get(0)!;
        // What burns next to it is something else.
        const before = (me.hp = PLAYER.hp);
        w.step();
        if (ember.state !== state && me.hp < before - EMBER.sears) hit.push(state);
        Object.assign(me, { hp: PLAYER.hp, invuln: 0 });
        w.beastHp = 100;
      }
      return hit;
    };
    expect(at(first - 8)).toEqual(['first']);
    expect(at((first + second) / 2)).toEqual(['second']);
    expect(at((second + third) / 2)).toEqual(['third']);
    expect(at(third + 10)).toEqual([]);
  });

  it('quema a quien se pega a él', () => {
    const { w, ember } = facing('burn', 6);
    const me = w.players.get(0)!;
    stand(w, ember.x + 30, ember.y);
    for (let i = 0; i < EMBER.every + 2; i++) w.step();
    expect(me.hp).toBeLessThan(PLAYER.hp);
  });
});

describe('nadie lo tiene quieto para siempre', () => {
  it('con alguien siempre a su lado, sigue mordiendo el corazón', () => {
    const { w, ember } = facing('walk');
    Object.assign(ember, { x: 0, y: -20, cooldown: 0 });
    const done = new Set<string>();
    for (let i = 0; i < sec(20); i++) {
      stand(w, ember.x + 45, ember.y);
      live(w);
      done.add(ember.state);
    }
    expect([...done]).toEqual(expect.arrayContaining(['slam', 'bite']));
  });

  it('pasada la noche, cada mordisco es mayor que el anterior', () => {
    const { w, ember } = facing('gape');
    const bite = (): number => {
      Object.assign(ember, { state: 'gape', age: DEF.states.gape.ticks!, x: 0, y: 0 });
      w.beastHp = 200;
      w.enemies = [ember];
      Object.assign(w, { food: 50 });
      stand(w, 240, 0);
      w.step();
      return 200 - w.beastHp;
    };
    const first = bite();
    w.clock = NIGHT_TICKS;
    w.overtime = EMBER.rages;
    expect(bite() / first).toBeCloseTo(2, 1);
    w.overtime = 2 * EMBER.rages;
    expect(bite() / first).toBeCloseTo(5, 1);
  });

  it('sus golpes en el suelo aplastan a las plantas despiertas', () => {
    const { w, ember } = facing('raise');
    const ally = w.spawnEnemy(EnemyKind.Pumpkin, ember.x + 40, ember.y)!;
    ember.age = DEF.states.raise.ticks!;
    const before = ally.hp;
    w.step();
    expect(ally.hp).toBeLessThan(before);
  });
});

it('lo que se ve alto es lo que la lava despierta', () => {
  const at = (stage: number, t: number): boolean => isGrown({ stage: stage as 0, crop: Crop.Corn, t });
  const { grow } = CROPS[Crop.Corn];
  expect([at(Stage.Growing, grow * 0.4), at(Stage.Growing, grow * 0.5), at(Stage.Ripe, 0)]).toEqual([
    false,
    true,
    true,
  ]);
});

it('un disparo de lado le da a la altura de la cabeza, y por encima pasa', () => {
  const hits = (up: number): boolean => {
    const { w, ember } = facing('burn', 6);
    const { hp } = ember;
    w.shoot({ kind: Shot.Pebble, angle: 0, speed: 300, life: sec(0.5), damage: 12 }, 0, -90, ember.y - up);
    for (let i = 0; i < sec(0.5); i++) live(w);
    return ember.hp < hp;
  };
  expect([0, 62, 80, 110].map(hits)).toEqual([true, true, true, false]);
});
