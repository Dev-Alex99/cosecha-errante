import { describe, expect, it } from 'vitest';
import { preyOf } from '../src/content/enemies/moves.ts';
import { nestQueen, tastiest } from '../src/content/enemies/nest-queen.ts';
import {
  BEAST,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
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
  World,
  nightBudget,
  sec,
  type Enemy,
} from '../src/index.ts';

const DEF = nestQueen;
const HEAL = QUEEN.heals;

/** At the pass, a step before the last night falls. */
function waiting(players = 1, difficulty: Difficulty = Difficulty.Normal): World {
  const w = new World(7);
  w.difficulty = difficulty;
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  for (const { mover } of w.players.values()) Object.assign(mover, { x: 260, y: 0 });
  Object.assign(w, { leg: Leg.Pass, distance: BEAST.journey, clock: DAY_TICKS - 1, enemies: [], day: 4 });
  return w;
}
const queenOf = (w: World): Enemy => w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!;

/** A tick in which neither the beast nor anybody else dies. */
function live(w: World): void {
  Object.assign(w, { beastHp: BEAST.hp, food: 50 });
  for (const p of w.players.values()) Object.assign(p, { hp: PLAYER.hp, downed: false });
  w.events.length = 0;
  w.step();
}
/** Alone with her, already up there and with nothing else on its way. */
function facing(x = 0, y = -60, players = 1): { w: World; queen: Enemy } {
  const w = waiting(players);
  live(w);
  const queen = queenOf(w);
  w.enemies = [queen];
  w['wave'].budget = 0;
  Object.assign(queen, { x, y, state: 'walk', age: 0 });
  return { w, queen };
}
const ripe = (w: World, ...plots: number[]): void => {
  for (const i of plots) w.plots[i] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1 };
};
function until(w: World, done: () => boolean, seconds = 30): void {
  for (let i = 0; i < sec(seconds) && !done(); i++) {
    live(w);
    w.enemies = w.enemies.filter(({ kind }) => kind === EnemyKind.NestQueen || ENEMIES[kind].family === 'awakened');
  }
  expect(done()).toBe(true);
}
/** Right behind the first plant of a bed, with her jaws on it. */
function eating(): { w: World; queen: Enemy } {
  const { w, queen } = facing(PLOTS[0].x, PLOTS[0].y - QUEEN.behind);
  ripe(w, 0);
  until(w, () => queen.state === 'eat', 1);
  return { w, queen };
}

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
        const tough = LAST_NIGHT.toughness[difficulty][players - 1];
        // The day lasts a tick more than what is told here.
        expect(maxHp / (DEF.hp * DEF.takes * nightBudget(4, players, difficulty) * tough)).toBeCloseTo(1, 2);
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
    w.plots[10] = { stage: Stage.Restless, crop: Crop.Chili, t: 0, patience: 1 };
    w.plots[1] = { stage: Stage.Growing, crop: Crop.Chili, t: 0, patience: 1 };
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
      Object.assign(queen, { state, age: 0 });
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
    expect(said).toHaveLength(9);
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
      expect(w.beastHp).toBe(BEAST.hp - QUEEN.bite);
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

  it('entonces solo se para por las plantas despiertas, que si no la vencerían solas', () => {
    const { w, queen } = facing(0, -60);
    w.clock = NIGHT_TICKS;
    w.spawnEnemy(EnemyKind.Pumpkin, 30, -60);
    until(w, () => queen.state === 'raise', 2);
    until(w, () => queen.state === 'slam', 2);
    expect(w.enemies[1].hp).toBeCloseTo(w.enemies[1].maxHp - QUEEN.crushes);
  });
});

it.each([1, 4])('un equipo de %i que solo cultiva y alimenta, sin tocarla, pierde antes de tres minutos', (players) => {
  const { w } = facing(0, -100, players);
  let ticks = 0;
  for (; w.phase === Phase.Playing && ticks < sec(180); ticks++) {
    // A garden that never runs out, a beast that is never hungry and a pumpkin for it every six seconds.
    if (ticks % sec(6) === 0) {
      ripe(w, 0, 1, 2, 6, 7, 8);
      w.beastHp = Math.min(BEAST.hp, w.beastHp + CROPS[Crop.Pumpkin].effect!.heal!);
    }
    w.food = 80;
    w.enemies = w.enemies.filter(({ kind }) => kind === EnemyKind.NestQueen);
    w.step();
  }
  expect(w.phase).toBe(Phase.Lost);
  expect(ticks).toBeGreaterThan(sec(40));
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
    for (const part of QUEEN.hides) {
      w.hurtEnemy(queen, 9999, 1, 0, 0, 0);
      expect(queen).toMatchObject({ state: 'dive', hp: part * queen.maxHp });
      const { x, y } = queen;
      until(w, () => queen.state === 'climb', 2);
      expect(Math.hypot(queen.x - x, queen.y - y)).toBeGreaterThan(0);
      until(w, () => queen.state !== 'climb', 4);
    }
    w.hurtEnemy(queen, 9999, 1, 0, 0, 0);
    expect(queen.hp).toBeLessThanOrEqual(0);
  });

  it('el fuego también la esconde', () => {
    const { w, queen } = facing(40, -60);
    Object.assign(queen, { hp: QUEEN.hides[0] * queen.maxHp + 0.5, burn: sec(4) });
    until(w, () => queen.state === 'dive', 2);
    expect(queen).toMatchObject({ hp: QUEEN.hides[0] * queen.maxHp, burn: 0 });
  });

  it('cuando cae amanece y se gana, a cualquier hora; mientras vive, no', () => {
    for (const clock of [sec(12), NIGHT_TICKS]) {
      const { w, queen } = facing(40, -60);
      w.clock = clock;
      for (let i = 0; i < sec(2); i++) live(w);
      expect(w.phase).toBe(Phase.Playing);
      Object.assign(queen, { hp: 1, brood: QUEEN.hides.length, state: 'walk' });
      w.hurtEnemy(queen, 20, 1, 0, 0, NO_OWNER);
      const told = w.events.filter(({ type }) => type === Ev.Kill);
      live(w);
      live(w);
      expect(w).toMatchObject({ phase: Phase.Won, night: false });
      expect(told).toHaveLength(1);
      // The light does not find her again.
      for (let i = 0; i < sec(4); i++) {
        live(w);
        expect(w.events.filter(({ type }) => type === Ev.Kill)).toEqual([]);
      }
    }
  });
});
