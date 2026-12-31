import { describe, expect, it } from 'vitest';
import { nestQueen } from '../src/content/enemies/nest-queen.ts';
import { preyOf } from '../src/content/minds/moves.ts';
import { tastiest } from '../src/content/minds/queen.ts';
import {
  ARENA_RX,
  ARENA_RY,
  BEAST,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  Difficulty,
  EnemyKind,
  Ev,
  FIRST_REIGN,
  LAST_NIGHT,
  Leg,
  MAX_ENEMIES,
  NIGHT_TICKS,
  NO_OWNER,
  PLAYER,
  PLOTS,
  Phase,
  QUEEN,
  Shot,
  Stage,
  nightBudget,
  sec,
  type Enemy,
  USES,
} from '../src/index.ts';

import { eating, facing, live, queenOf, ripe, until, waiting } from './queen-scene.ts';

const DEF = nestQueen;
const HEAL = FIRST_REIGN.heals;

describe('la Reina llega al caer la última noche', () => {
  it('una sola, siempre, aunque ya no quepa nadie más, y nunca otra noche', () => {
    for (const full of [false, true]) {
      const w = waiting();
      for (let i = 0; full && i < MAX_ENEMIES; i++) w.spawnEnemy(EnemyKind.Wasp, i, 0);
      const seen = new Set<number>();
      for (let i = 0; i < NIGHT_TICKS + sec(20); i++) {
        live(w);
        for (const { id, kind } of w.enemies) if (kind === EnemyKind.NestQueen) seen.add(id);
      }
      expect(seen.size).toBe(1);
      expect([w.night, w.phase]).toEqual([true, Phase.Playing]);
    }
    const other = waiting();
    Object.assign(other, { leg: Leg.Road, distance: 0 });
    for (let i = 0; i < NIGHT_TICKS; i++) live(other);
    expect(queenOf(other)).toBeUndefined();
  });

  it('con el sitio y la vida de una parte de los enemigos de esa noche, y sin la que se suma por jugador', () => {
    for (const difficulty of [Difficulty.Normal, Difficulty.Hard])
      for (const players of [1, 2, 3, 4]) {
        const w = waiting(players, difficulty);
        // All of them have been there from the beginning.
        w['wave'].worked = players * DAY_TICKS;
        live(w);
        const { maxHp, hp, state } = queenOf(w);
        const tough = (DEF.toughness ?? LAST_NIGHT.toughness)[difficulty][players - 1];
        // The day lasts a tick more than what is told here.
        expect(maxHp / (DEF.hp * DEF.takes * nightBudget(3, players, difficulty) * tough)).toBeCloseTo(1, 2);
        expect([hp, state]).toEqual([maxHp, 'climb']);
      }
  });

  it('mientras sube no se la puede tocar', () => {
    const w = waiting();
    live(w);
    const queen = queenOf(w);
    w.hurtEnemy(queen, 50, 1, 0, 0, 0);
    expect(queen.hp).toBe(queen.maxHp);
    until(w, () => queen.state === 'walk', 4);
    w.hurtEnemy(queen, 5, 1, 0, 0, 0);
    expect(queen.hp).toBe(queen.maxHp - (5 - DEF.armour));
    w.hurtEnemy(queen, DEF.armour, 1, 0, 0, 0);
    expect(queen.hp).toBe(queen.maxHp - (5 - DEF.armour));
  });

  it('si el equipo cambia, su vida es la de quienes quedan, y lo que ya ha perdido no cambia', () => {
    const { w, queen } = facing(0, -60, 3);
    queen.hp = queen.maxHp * 0.8;
    const { maxHp } = queen;
    for (let id = 3; id < 4; id++) w.addPlayer(id);
    expect(queen.maxHp).toBeGreaterThan(maxHp);
    expect(queen.hp / queen.maxHp).toBeCloseTo(0.8);
    w.setAbsent(3, true);
    expect(queen.hp / queen.maxHp).toBeCloseTo(0.8);
    expect(queen.maxHp).toBeCloseTo(maxHp, 0);
  });
});

describe('come lo que está maduro', () => {
  it('va al huerto que más tiene, y dentro de él a la planta más cercana', () => {
    const { w } = facing();
    expect(tastiest(w, { x: 0, y: 0 })).toBe(-1);
    ripe(w, 0, 9);
    w.plots[10] = {
      stage: Stage.Restless,
      crop: Crop.Chili,
      t: 0,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
    w.plots[1] = {
      stage: Stage.Growing,
      crop: Crop.Chili,
      t: 0,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
    expect(tastiest(w, { x: -40, y: -20 })).toBe(9);
    expect(tastiest(w, { x: 140, y: 74 })).toBe(10);
    // Not for one more: it is not worth crossing all the shell.
    expect(tastiest(w, { x: -112, y: -84 })).toBe(0);
  });

  it('una tras otra, y cada una le devuelve vida sin pasar de la suya', () => {
    const { w, queen } = facing(PLOTS[0].x - 20, PLOTS[0].y - 20);
    ripe(w, 0, 1);
    queen.hp = queen.maxHp * (1 - HEAL * 1.5);
    const eaten: number[] = [];
    for (let i = 0; i < sec(12) && eaten.length < 4; i++) {
      live(w);
      for (const { type, x, a } of w.events) if (type === Ev.Eaten) eaten.push(x, a);
    }
    expect(eaten).toEqual([PLOTS[0].x, Crop.Corn, PLOTS[1].x, Crop.Corn]);
    expect([w.plots[0].stage, w.plots[1].stage]).toEqual([Stage.Empty, Stage.Empty]);
    expect(queen.hp).toBe(queen.maxHp);
    expect(queen.state).toBe('swallow');
  });

  it('se come la que tiene bajo las mandíbulas, aunque madure otra en otro huerto', () => {
    const { w, queen } = facing(PLOTS[9].x, PLOTS[9].y - QUEEN.behind);
    ripe(w, 9);
    until(w, () => queen.state === 'eat', 1);
    ripe(w, 0);
    until(w, () => queen.state === 'swallow', 4);
    expect([w.plots[0].stage, w.plots[9].stage]).toEqual([Stage.Ripe, Stage.Empty]);
  });

  it('un cultivo se la quita de la boca y una piedra no', () => {
    const stone = eating();
    stone.w.hurtEnemy(stone.queen, 5, 1, 0, 0, 0);
    expect(stone.queen.state).toBe('eat');
    const { w, queen } = eating();
    w.stock[Crop.Pumpkin] = 1;
    const { mover } = w.players.get(0)!;
    Object.assign(mover, { x: queen.x + 80, y: queen.y });
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: queen.x, ay: queen.y, buttons: Btn.Use, crop: Crop.Pumpkin });
    until(w, () => queen.state !== 'eat', 2);
    expect(queen.hp).toBeLessThan(queen.maxHp);
    expect(w.plots[0].stage).toBe(Stage.Ripe);
  });

  it.each([
    ['la cosechan', { stage: Stage.Empty }],
    ['despierta', { stage: Stage.Restless, t: CROPS[Crop.Corn].restless - 1 }],
  ])('si %s mientras come, se queda sin ella', (_, change) => {
    const { w, queen } = eating();
    queen.hp = queen.maxHp * 0.9;
    Object.assign(w.plots[0], change);
    until(w, () => queen.state === 'reel', 1);
    expect(queen.hp).toBeCloseTo(queen.maxHp * 0.9);
  });
});

describe('sus golpes', () => {
  it('cada cosa que hace dura lo que dice su estado, que es como el cliente sabe cuándo cae el golpe', () => {
    const lasts = (state: Enemy['state']): number => {
      const { w, queen } = eating();
      const bare = ['shed', 'aim', 'stuck', 'skid', 'gnash', 'rend'].includes(state);
      Object.assign(queen, { state, age: 0, brood: bare ? FIRST_REIGN.steps.length : 0 });
      let ticks = 0;
      until(w, () => {
        if (queen.state === state) ticks = queen.age + 1;
        return queen.state !== state;
      });
      return ticks;
    };
    const said = Object.entries(DEF.states).flatMap(([state, { ticks }]) =>
      ticks === undefined ? [] : [[state, ticks]],
    );
    expect(said).toHaveLength(18);
    expect(said.map(([state]) => [state, lasts(state as Enemy['state'])])).toEqual(said);
  });

  it('entre un mordisco al corazón y el siguiente pasa un rato', () => {
    const { w, queen } = facing(0, -40);
    until(w, () => queen.state === 'bite');
    const first = w.tick;
    until(w, () => queen.state === 'gape');
    expect(w.tick - first).toBeGreaterThanOrEqual(QUEEN.chews);
  });

  it('a quien se acerca lo avisa un segundo y golpea el suelo a su alrededor', () => {
    const { w, queen } = facing(0, -90);
    const { mover } = w.players.get(0)!;
    Object.assign(mover, { x: QUEEN.near + 6, y: -90 });
    live(w);
    expect(queen.state).toBe('walk');
    Object.assign(mover, { x: queen.x + QUEEN.near - 4, y: queen.y });
    until(w, () => queen.state === 'raise', 1);
    const { tick } = w;
    until(w, () => queen.state === 'slam', 2);
    expect(w.tick - tick).toBe(sec(1));
    expect(w.players.get(0)!.hp).toBe(PLAYER.hp - DEF.damage);
    expect(w.events).toContainEqual(expect.objectContaining({ type: Ev.Slam, a: 1 }));

    // Whoever has gone far enough by then is not hit.
    queen.cooldown = 0;
    until(w, () => queen.state === 'raise', 1);
    Object.assign(mover, { x: queen.x + QUEEN.slam + 1, y: queen.y });
    until(w, () => queen.state === 'slam', 2);
    expect(w.players.get(0)!.hp).toBe(PLAYER.hp);
  });

  it('sin plantas va al corazón y lo muerde, lo mismo con cuatro jugadores que con uno', () => {
    for (const players of [1, 4]) {
      const { w, queen } = facing(0, -90, players);
      until(w, () => queen.state === 'bite');
      expect(w.beastHp).toBe(BEAST.hp - FIRST_REIGN.bite);
      expect(Math.hypot(queen.x, queen.y)).toBeLessThan(60);
    }
  });

  it('cuando pasa lo que dura una noche deja de comer y de defenderse, y va al corazón', () => {
    const { w, queen } = facing(PLOTS[1].x, PLOTS[1].y - 30);
    ripe(w, 0, 1, 2);
    w.clock = NIGHT_TICKS;
    const { mover } = w.players.get(0)!;
    const done = new Set<string>();
    until(w, () => {
      Object.assign(mover, { x: queen.x + 20, y: queen.y });
      done.add(queen.state);
      return queen.state === 'bite';
    });
    expect(done).toEqual(new Set(['walk', 'gape', 'bite']));
    expect([w.phase, w.clock]).toEqual([Phase.Playing, NIGHT_TICKS]);
  });

  it('entonces tampoco la paran las plantas despiertas, que la tendrían ahí para siempre', () => {
    const { w, queen } = facing(0, -60);
    w.clock = NIGHT_TICKS;
    w.spawnEnemy(EnemyKind.Pumpkin, 30, -60);
    const done = new Set<string>();
    until(w, () => {
      done.add(queen.state);
      return queen.state === 'bite';
    });
    expect(done).toEqual(new Set(['walk', 'gape', 'bite']));
  });
});

describe('las plantas despiertas van contra ella', () => {
  it('antes que contra los jugadores, y le quitan vida, pero no mientras no se la puede tocar', () => {
    for (const kind of [EnemyKind.Corn, EnemyKind.Chili, EnemyKind.Pumpkin]) {
      const { w, queen } = facing(0, -100);
      Object.assign(w.players.get(0)!.mover, { x: 60, y: -20 });
      const plant = w.spawnEnemy(kind, 60, -60)!;
      until(w, () => queen.hp < queen.maxHp, 8);
      expect(w.players.get(0)!.hp).toBe(PLAYER.hp);
      queen.state = 'dive';
      queen.age = -999;
      const { hp } = queen;
      Object.assign(plant, { x: 100, y: -20, state: 'walk' });
      w.projectiles = [];
      for (let i = 0; i < sec(3); i++) live(w);
      expect(queen.hp).toBe(hp);
    }
  });

  it('mientras no se la puede tocar, a ella no la siguen', () => {
    const { w, queen } = facing(0, -100);
    const plant = w.spawnEnemy(EnemyKind.Corn, 30, -80)!;
    expect(preyOf(w, plant)).toMatchObject({ x: 0, y: -100 });
    queen.state = 'dive';
    expect(preyOf(w, plant)).toMatchObject({ x: 260, y: 0 });
  });

  it('cada grano del maíz le da una sola vez, y su coraza no lo frena', () => {
    const { w, queen } = facing(0, -100);
    w.shoot({ kind: Shot.EnemyKernel, angle: 0, speed: 150, life: 45, damage: 8 }, NO_OWNER, -30, -100);
    for (let i = 0; i < sec(1); i++) live(w);
    expect(queen.maxHp - queen.hp).toBeCloseTo(8);
  });

  it('y ella las golpea', () => {
    const { w, queen } = facing(0, -100);
    const plant = w.spawnEnemy(EnemyKind.Pumpkin, 30, -100)!,
      far = w.spawnEnemy(EnemyKind.Pumpkin, 230, -100)!;
    queen.state = 'raise';
    until(w, () => queen.state === 'slam', 2);
    expect(plant.maxHp - plant.hp).toBeCloseTo(QUEEN.crushes);
    expect(far.hp).toBe(far.maxHp);
  });
});

describe('su final', () => {
  it('con cada parte de su vida que pierde se esconde y sube por otro lado, y ningún golpe se salta una', () => {
    const { w, queen } = facing(40, -60);
    for (const [part, does] of FIRST_REIGN.steps) {
      w.hurtEnemy(queen, 9999, 1, 0, 0, 0);
      expect(queen).toMatchObject({ state: does, hp: part * queen.maxHp });
      if (does === 'shed') break;
      // As soon as she hides, where she will come up is told, and it is the edge.
      live(w);
      const told = w.events.filter(({ type }) => type === Ev.Assault);
      expect(told).toMatchObject([{ a: EnemyKind.NestQueen }]);
      const [{ x, y }] = told;
      expect((x / ARENA_RX) ** 2 + (y / ARENA_RY) ** 2).toBeCloseTo(1, 1);
      until(w, () => queen.state === 'climb', 2);
      expect(Math.hypot(queen.x - x, queen.y - y)).toBeLessThan(4);
      until(w, () => queen.state !== 'climb', 4);
    }
    // While her gown breaks nothing reaches her. After it there is nothing left to hide in.
    w.hurtEnemy(queen, 9999, 1, 0, 0, 0);
    expect(queen.hp).toBeGreaterThan(0);
    until(w, () => queen.state !== 'shed', 3);
    w.hurtEnemy(queen, 9999, 1, 0, 0, 0);
    expect(queen.hp).toBeLessThanOrEqual(0);
  });

  it('el fuego también la esconde', () => {
    const { w, queen } = facing(40, -60);
    Object.assign(queen, { hp: FIRST_REIGN.steps[0][0] * queen.maxHp + 0.5, burn: sec(4) });
    until(w, () => queen.state === 'dive', 2);
    expect(queen).toMatchObject({ hp: FIRST_REIGN.steps[0][0] * queen.maxHp, burn: 0 });
  });

  it('cuando cae amanece y se abre el paso, a cualquier hora; mientras vive, no', () => {
    for (const clock of [sec(12), NIGHT_TICKS]) {
      const { w, queen } = facing(40, -60);
      w.clock = clock;
      for (let i = 0; i < sec(2); i++) live(w);
      expect(w.phase).toBe(Phase.Playing);
      Object.assign(queen, { hp: 1, brood: FIRST_REIGN.steps.length, state: 'run' });
      w.hurtEnemy(queen, 20, 1, 0, 0, 0);
      const told = w.events.filter(({ type }) => type === Ev.Kill);
      live(w);
      live(w);
      expect(w).toMatchObject({ leg: Leg.Descent, night: false, phase: Phase.Playing });
      expect(told).toHaveLength(1);
      // The light does not find her again.
      for (let i = 0; i < sec(4); i++) {
        live(w);
        expect(w.events.filter(({ type }) => type === Ev.Kill)).toEqual([]);
      }
    }
  });
});

describe('lo que se ve de ella es lo que se golpea', () => {
  /** Whether a stone from there, with that angle, takes life from her. */
  function hits(x: number, y: number, angle: number): boolean {
    const { w, queen } = facing(0, 0);
    queen.hp = queen.maxHp;
    Object.assign(queen, { state: 'reel', age: 0 });
    w.shoot({ kind: Shot.Pebble, angle, speed: 300, life: sec(0.5), damage: 12 }, 0, x, y);
    for (let i = 0; i < sec(0.5); i++) live(w);
    return queen.hp < queen.maxHp;
  }

  it('un disparo de lado le da en la cabeza, y por encima de ella pasa', () => {
    expect([-90, 90].map((x) => hits(x, -DEF.tall! - 20, x < 0 ? 0 : Math.PI))).toEqual([true, true]);
    expect(hits(-90, -DEF.tall! - 40, 0)).toBe(false);
    expect(hits(-90, 40, 0)).toBe(false);
  });

  it('quien está detrás de ella dispara hacia fuera sin darle, y hacia ella le da', () => {
    expect(hits(0, -50, -Math.PI / 2)).toBe(false);
    expect(hits(12, -50, 0)).toBe(false);
    expect(hits(12, -50, Math.PI)).toBe(true);
    expect(hits(0, -80, Math.PI / 2)).toBe(true);
  });

  it('una llamarada a su cabeza la quema', () => {
    const { w, queen } = facing(0, 0);
    const burnt = (x: number, y: number, aim: number): boolean => {
      Object.assign(queen, { burn: 0, state: 'reel', age: 0, hp: queen.maxHp });
      const player = w.players.get(0)!;
      Object.assign(player.mover, { x, y });
      player.aim = aim;
      USES[Crop.Chili]!(w, player, { mx: 0, my: 0, ax: 100, ay: 0, buttons: 0, crop: Crop.Chili, seq: 0 });
      return queen.burn > 0;
    };
    expect([-DEF.tall!, 60, -150].map((y) => burnt(-70, y, 0))).toEqual([true, false, false]);
    // From behind, only towards her: down, and not up nor to the side where she is not.
    const DOWN = Math.PI / 2;
    for (const y of [-45, -72]) expect([DOWN, -DOWN, 0].map((aim) => burnt(4, y, aim))).toEqual([true, false, false]);
    // Next to her feet, as next to anybody.
    expect([0, Math.PI].map((aim) => burnt(-20, 0, aim))).toEqual([true, true]);
  });
});
