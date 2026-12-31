import { describe, expect, it } from 'vitest';
import { nightBudget } from '../src/systems/spawns.ts';
import {
  AWAKENED_MULT,
  BARN,
  BEAST,
  Btn,
  CROPS,
  Crop,
  Difficulty,
  EnemyKind,
  Ev,
  GameHost,
  MOUTH,
  NIGHT,
  PICKUP,
  PLAYER,
  PLOTS,
  Phase,
  Shot,
  Stage,
  World,
  canUseCrop,
  clippedNumbers,
  computeStats,
  copyMover,
  createMover,
  decodeInput,
  decodeSnapshot,
  encodeInput,
  encodeSnapshot,
  sec,
  stepMover,
  withAck,
  type PlayerInput,
} from '../src/index.ts';
import { playRun } from './run.ts';

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 100,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});

function playing(): World {
  const w = new World(7);
  w.addPlayer(0);
  w.start();
  // The nests have their own tests.
  w.enemies = [];
  return w;
}
function standOn(w: World, x: number, y: number): void {
  const m = w.players.get(0)!.mover;
  m.x = x;
  m.y = y;
}
function interact(w: World, crop = 0): void {
  w.players.get(0)!.interactCd = 0;
  w.applyInput(0, input({ buttons: Btn.Interact, crop }));
}
function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) w.step();
}

describe('cultivos', () => {
  it('planta, riega, madura y cosecha', () => {
    const w = playing();
    standOn(w, PLOTS[0].x, PLOTS[0].y);
    interact(w);
    interact(w);
    expect(w.plots[0].stage).toBe(Stage.Growing);
    run(w, CROPS[Crop.Corn].grow);
    expect(w.plots[0].stage).toBe(Stage.Ripe);
    w.stock.fill(0);
    const before = w.stock[Crop.Corn];
    standOn(w, PLOTS[0].x, PLOTS[0].y);
    interact(w);
    expect(w.stock[Crop.Corn]).toBe(before + CROPS[Crop.Corn].yield);
    expect(w.plots[0].stage).toBe(Stage.Empty);
  });

  it('sin regar no crece', () => {
    const w = playing();
    standOn(w, PLOTS[0].x, PLOTS[0].y);
    interact(w);
    run(w, CROPS[Crop.Corn].grow * 2);
    expect(w.plots[0].stage).toBe(Stage.Dry);
  });

  it('si nadie cosecha, despierta como enemigo y al morir suelta el triple', () => {
    const w = playing();
    const def = CROPS[Crop.Pumpkin];
    w.plots[0] = { stage: Stage.Growing, crop: Crop.Pumpkin, t: 0, patience: 1, compost: false, frozen: false };
    run(w, def.grow + def.ripe + def.restless);
    const e = w.enemies.find((q) => q.kind === EnemyKind.Pumpkin)!;
    expect(e).toBeDefined();
    w.hurtEnemy(e, 9999, 1, 0, 0, 0);
    expect(w.pickups.filter((k) => k.crop === Crop.Pumpkin)).toHaveLength(def.yield * AWAKENED_MULT);
    expect(w.players.get(0)!.kills).toBe(1);
  });
});

describe('el almacén', () => {
  /** With that much corn, on a ripe plot of corn and with nothing on the ground. */
  function beforeHarvest(corn: number): World {
    const w = playing();
    w.stock.fill(0);
    w.stock[Crop.Corn] = corn;
    standOn(w, PLOTS[0].x, PLOTS[0].y);
    w.plots[0] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1, compost: false, frozen: false };
    return w;
  }

  it('guarda lo que cabe de una cosecha, y el resto cae al suelo y dura lo que dice la pantalla', () => {
    const w = beforeHarvest(BARN - 1);
    interact(w);
    const left = CROPS[Crop.Corn].yield - 1;
    expect(w.stock[Crop.Corn]).toBe(BARN);
    expect(w.pickups.map((k) => k.crop)).toEqual(Array.from({ length: left }, () => Crop.Corn));
    expect(w.plots[0].stage).toBe(Stage.Empty);
    run(w, PICKUP.life - 1);
    expect(w.pickups).toHaveLength(left);
    run(w, 1);
    expect(w.pickups).toEqual([]);
  });

  it('lleno no recoge ni arrastra nada; con sitio, solo lo que cabe', () => {
    const w = beforeHarvest(BARN);
    interact(w);
    const places = () => w.pickups.map(({ x, y }) => [x, y]);
    const before = places();
    run(w, 30);
    expect([w.stock[Crop.Corn], places()]).toEqual([BARN, before]);
    w.stock[Crop.Corn] = BARN - 2;
    run(w, 30);
    expect([w.stock[Crop.Corn], w.pickups.length]).toEqual([BARN, before.length - 2]);
  });
});

describe('la dificultad', () => {
  it('se elige antes de empezar, hace más grandes las noches y sigue al repetir', () => {
    const host = new GameHost(2, () => 7);
    host.join();
    const choose = (difficulty: Difficulty) => host.command(0, { t: 'difficulty', difficulty });
    expect(host.world.difficulty).toBe(Difficulty.Normal);
    choose(Difficulty.Hard);
    host.command(0, { t: 'start' });
    choose(Difficulty.Normal);
    expect(host.world.difficulty).toBe(Difficulty.Hard);
    host.world.hurtBeast(9999);
    host.command(0, { t: 'restart' });
    expect(host.world).toMatchObject({ phase: Phase.Playing, difficulty: Difficulty.Hard });
    for (const [i, times] of NIGHT.byTeam[Difficulty.Normal].entries()) {
      const [normal, hard] = [Difficulty.Normal, Difficulty.Hard].map((d) => nightBudget(2, i + 1, d));
      expect(hard / normal).toBeCloseTo(NIGHT.byTeam[Difficulty.Hard][i] / times);
      expect(hard).toBeGreaterThan(normal);
    }
  });

  it('en la normal, a cada persona le tocan los mismos enemigos que jugando solo', () => {
    const each = (players: number, day: number): number => nightBudget(day, players, Difficulty.Normal) / players;
    for (const day of [1, 2, 3])
      for (const players of [2, 3, 4]) expect(each(players, day) / each(1, day)).toBeCloseTo(1, 1);
  });
});

describe('bestia', () => {
  it('come más cuantos más juegan, y no cuenta a quien está ausente', () => {
    const eaten = (players: number, absent = 0): number => {
      const w = new World(7);
      for (let id = 0; id < players; id++) w.addPlayer(id);
      for (let id = 0; id < absent; id++) w.setAbsent(id, true);
      w.start();
      const { food } = w;
      run(w, sec(1));
      return food - w.food;
    };
    BEAST.foodPerSec.forEach((food, i) => expect(eaten(i + 1)).toBeCloseTo(food));
    expect(eaten(4, 3)).toBeCloseTo(BEAST.foodPerSec[0]);
  });

  it('come del almacén común', () => {
    const w = playing();
    w.food = 20;
    standOn(w, MOUTH.x, MOUTH.y);
    interact(w, Crop.Pumpkin);
    expect(w.food).toBe(20 + CROPS[Crop.Pumpkin].food);
    expect(w.stock[Crop.Pumpkin]).toBe(0);
  });

  it('hambrienta se detiene y pierde vida', () => {
    const w = playing();
    w.food = 0;
    const { beastHp, distance } = w;
    run(w, 30);
    expect(w.distance).toBe(distance);
    expect(w.beastHp).toBeLessThan(beastHp);
  });
});

describe('jugador', () => {
  it('caer no termina la partida: se levanta solo a costa de la bestia', () => {
    const w = playing();
    const p = w.players.get(0)!;
    p.downed = true;
    p.hp = 0;
    const hp = w.beastHp;
    run(w, PLAYER.selfReviveTicks);
    expect(p.downed).toBe(false);
    expect(w.beastHp).toBe(hp - PLAYER.selfReviveBeastCost);
  });

  it('un compañero lo levanta gratis', () => {
    const w = playing();
    const p = w.players.get(0)!,
      o = w.addPlayer(1);
    p.downed = true;
    p.hp = 0;
    o.mover.x = p.mover.x + 10;
    o.mover.y = p.mover.y;
    const hp = w.beastHp;
    run(w, PLAYER.reviveTicks);
    expect(p.downed).toBe(false);
    expect(w.beastHp).toBe(hp);
  });

  it('un compañero que no está al lado no lo levanta', () => {
    const w = playing();
    const p = w.players.get(0)!,
      o = w.addPlayer(1);
    p.downed = true;
    o.mover.x = p.mover.x + PLAYER.reviveRange + 5;
    o.mover.y = p.mover.y;
    run(w, PLAYER.reviveTicks);
    expect(p.downed).toBe(true);
  });
});

// Rules that the games of `pnpm repetir --contra` never reach, or that they cannot tell from a broken one.
describe('casos raros', () => {
  it('si el compañero termina de levantarte justo cuando ibas a hacerlo solo, la bestia no paga', () => {
    const w = playing();
    const p = w.players.get(0)!,
      o = w.addPlayer(1);
    Object.assign(o.mover, p.mover);
    Object.assign(p, { downed: true, hp: 0, downT: PLAYER.selfReviveTicks - 1, revive: PLAYER.reviveTicks - 1 });
    const hp = w.beastHp;
    w.step();
    expect(p.downed).toBe(false);
    expect(w.beastHp).toBe(hp);
  });

  it('tras la victoria, levantarse solo ya no le cuesta vida a la bestia', () => {
    const w = playing();
    const p = w.players.get(0)!;
    Object.assign(w, { phase: Phase.Won, beastHp: 5 });
    Object.assign(p, { downed: true, hp: 0 });
    run(w, PLAYER.selfReviveTicks);
    expect(p.downed).toBe(false);
    expect(w).toMatchObject({ phase: Phase.Won, beastHp: 5 });
  });

  it('un ausente no actúa aunque llegue una orden suya, y avisar dos veces no cambia nada', () => {
    const w = playing();
    const p = w.players.get(0)!;
    w.setAbsent(0, true);
    p.mover.dashT = 3;
    w.setAbsent(0, true);
    expect(p.mover.dashT).toBe(3);
    const before = structuredClone(p);
    w.applyInput(0, input({ mx: 127, buttons: Btn.Fire }));
    expect(p).toEqual(before);
    expect(w.projectiles).toHaveLength(0);
  });

  it('entre dos envíos no se acumulan más de 200 sucesos', () => {
    const w = playing();
    const e = w.spawnEnemy(EnemyKind.Tick, 0, 0)!;
    e.hp = 1e6;
    for (let i = 0; i < 300; i++) w.hurtEnemy(e, 1, 1, 0, 0, 0);
    expect(w.events).toHaveLength(200);
  });

  it('los identificadores caben en dos bytes y tardan en repetirse', () => {
    const w = playing();
    const ids = new Set<number>();
    for (let i = 0; i < 65_535; i++) {
      ids.add(w.spawnEnemy(EnemyKind.Tick, 0, 0)!.id);
      w.enemies.length = 0;
    }
    const sorted = [...ids].toSorted((a, b) => a - b);
    expect([sorted.length, sorted[0], sorted.at(-1)]).toEqual([65_535, 1, 65_535]);
  });
});

describe('lo que se crea a mitad de un recorrido', () => {
  const count = (w: World, kind: number): number => w.projectiles.filter((s) => s.kind === kind).length;

  it('un disparo que al dar suelta otros los deja en el aire, y avanzan desde el tick siguiente', () => {
    const w = playing();
    const e = w.spawnEnemy(EnemyKind.Tick, -200, 0)!;
    e.hp = 1000;
    const hurt = w.hurtEnemy.bind(w);
    w.hurtEnemy = (...args) => {
      hurt(...args);
      if (count(w, Shot.Spit) > 0) return;
      for (let i = 0; i < 6; i++) w.shoot({ kind: Shot.Spit, angle: i, speed: 30, life: 9, damage: 1 }, 255, 0, 0);
    };
    w.shoot({ kind: Shot.Pebble, angle: 0, speed: 0, life: 9, damage: 1 }, 0, -200, 0);
    // One that comes later in the same walk.
    w.shoot({ kind: Shot.Kernel, angle: 0, speed: 0, life: 9, damage: 1 }, 0, 200, 0);
    w.step();
    expect([count(w, Shot.Pebble), count(w, Shot.Kernel), count(w, Shot.Spit)]).toEqual([0, 1, 6]);
    expect(w.projectiles.filter((s) => s.kind === Shot.Spit).every((s) => s.life === 9 && s.x === 0)).toBe(true);
    w.step();
    expect(w.projectiles.filter((s) => s.kind === Shot.Spit).every((s) => s.life === 8 && s.x !== 0)).toBe(true);
  });

  it('con el suelo lleno, lo que cae ocupa el sitio de lo más viejo', () => {
    const w = playing();
    w.pickups = [];
    for (let i = 0; i < PICKUP.most; i++) w.dropPickup(Crop.Corn, 100, 60);
    const [oldest, next] = w.pickups;
    w.step();
    expect(w.pickups[0]).toBe(oldest);
    w.dropPickup(Crop.Pumpkin, 100, 60);
    w.step();
    expect(w.pickups).toHaveLength(PICKUP.most);
    expect(w.pickups).not.toContain(oldest);
    expect(w.pickups[0]).toBe(next);
    expect(w.pickups.at(-1)!.crop).toBe(Crop.Pumpkin);
  });

  it('algo que cae al recoger otra cosa se queda en el suelo', () => {
    const w = playing();
    w.stock.fill(0);
    const { x, y } = w.players.get(0)!.mover;
    const emit = w.emit.bind(w);
    w.emit = (type, ...rest) => {
      emit(type, ...rest);
      if (type === Ev.Pickup && rest[2] === Crop.Corn) w.dropPickup(Crop.Pumpkin, 200, 0);
    };
    w.pickups.push({ id: 900, crop: Crop.Corn, x, y, life: 9 }, { id: 901, crop: Crop.Chili, x: -200, y: 0, life: 9 });
    w.step();
    expect(w.pickups.map((k) => k.crop)).toEqual([Crop.Chili, Crop.Pumpkin]);
  });

  it('un enemigo que pone otro mientras actúa no lo hace actuar hasta el tick siguiente', () => {
    const w = playing();
    w.spawnEnemy(EnemyKind.Wasp, 200, 0);
    const defOf = w.defOf.bind(w);
    w.defOf = (e) => {
      // `moveTo` asks for it, so this is in the middle of the walk.
      if (w.enemies.length === 1) w.spawnEnemy(EnemyKind.Wasp, -200, 0);
      return defOf(e);
    };
    w.step();
    const [, born] = w.enemies;
    expect(born).toMatchObject({ x: -200, age: 0 });
    w.step();
    expect(born.age).toBe(1);
    expect(born.x).not.toBe(-200);
  });

  it('un enemigo que nace de otro entra en la partida', () => {
    const w = playing();
    const e = w.spawnEnemy(EnemyKind.Tick, 100, 0)!;
    Object.assign(e, { hp: 0.01, burn: 5 });
    const kill = w.killEnemy.bind(w);
    w.killEnemy = (dead) => {
      kill(dead);
      w.spawnEnemy(EnemyKind.Wasp, dead.x, dead.y);
    };
    w.step();
    expect(w.enemies.map((o) => o.kind)).toEqual([EnemyKind.Wasp]);
  });
});

describe('red', () => {
  it('input y snapshot sobreviven al viaje', () => {
    const i = input({ seq: 70000, mx: -127, my: 90, ax: -512, ay: 77, buttons: 13, crop: 2 });
    expect(decodeInput(encodeInput(i))).toEqual(i);
    expect(decodeInput(new Uint8Array(5))).toBeNull();

    const w = playing();
    w.spawnEnemy(EnemyKind.Wasp, -120.5, 60.25);
    w.plots[3] = { stage: Stage.Ripe, crop: 2, t: 10, patience: 1, compost: false, frozen: false };
    w.applyInput(0, input({ buttons: Btn.Fire | Btn.Use }));
    const s = decodeSnapshot(withAck(encodeSnapshot(w), 4242));
    expect(s.ack).toBe(4242);
    expect(s.stock).toEqual(w.stock);
    expect(s.plots[3]).toMatchObject({ stage: Stage.Ripe, crop: 2 });
    expect([...s.enemies.values()][0]).toMatchObject({ kind: EnemyKind.Wasp, x: -120.5, y: 60.25, hp: 1 });
    expect(s.shots.size).toBe(w.projectiles.length);
    expect(s.events).toHaveLength(w.events.length);
    expect(s.players[0].fireCd).toBe(PLAYER.fireCooldown);
  });

  it.each(['downed', 'moving', 'absent'] as const)('el snapshot dice por separado quién está %s', (flag) => {
    const w = playing();
    w.addPlayer(1);
    const quiet = { downed: false, moving: false, absent: false };
    Object.assign(w.players.get(0)!, quiet, { invuln: 0, [flag]: true });
    Object.assign(w.players.get(1)!, quiet, { invuln: 1 });
    const { players } = decodeSnapshot(encodeSnapshot(w));
    expect(players[0]).toMatchObject({ ...quiet, [flag]: true, invuln: false });
    expect(players[1]).toMatchObject({ ...quiet, invuln: true });
  });

  it('un cultivo del que no queda nada no se puede usar', () => {
    const w = playing();
    w.stock = [1, 0, 0];
    expect([0, 1, 2].map((crop) => canUseCrop(w, crop))).toEqual([true, false, false]);
  });

  it('la predicción del cliente coincide con el servidor pese a la cuantización', () => {
    const host = new GameHost(1, () => 3);
    host.join();
    const local = createMover();
    copyMover(host.world.players.get(0)!.mover, local);
    for (let seq = 1; seq <= 200; seq++) {
      const i = input({
        seq,
        mx: Math.round(Math.sin(seq / 9) * 127),
        my: Math.round(Math.cos(seq / 7) * 127),
        buttons: seq % 40 === 0 ? Btn.Dash : 0,
      });
      host.input(0, i);
      stepMover(local, i, computeStats([]), false, false);
      const me = decodeSnapshot(host.step()!.get(0)!.snapshot).players[0];
      expect(Math.abs(me.x - local.x)).toBeLessThan(0.05);
      expect(Math.abs(me.y - local.y)).toBeLessThan(0.05);
    }
  });

  it('enviar inputs de más no hace correr más rápido', () => {
    const host = new GameHost(2, () => 3);
    host.join();
    const m = host.world.players.get(0)!.mover;
    m.x = -200;
    m.y = 0;
    let seq = 0;
    for (let t = 0; t < 60; t++) {
      for (let k = 0; k < 5; k++) host.input(0, input({ seq: ++seq, mx: 0, my: 127 }));
      host.step();
    }
    expect(m.y).toBeLessThanOrEqual((PLAYER.speed / 30) * 66);
  });
});

describe('partida completa', () => {
  it('sin jugar se pierde; un equipo de bots termina la travesía', () => {
    expect(playRun(1, 1, 'medio', false).won).toBe(false);
    const r = playRun(4, 5);
    expect(r.day).toBeGreaterThanOrEqual(3);
    expect(r.maxBytes).toBeLessThan(1400);
  });

  /**
   * What fits in a packet. These teams leave the shell the fullest: the first lets the plants wake up, the second fights
   * them all at once, and the third grows so much corn that most of it stays on the ground.
   */
  it.each(['despierta', 'temeraria', 'maiz'] as const)(
    'en la dificultad alta, con «%s», el snapshot cabe',
    (strategy) => {
      const before = clippedNumbers();
      const sizes = [0, 1, 2].map((game) => playRun(4, game * 7919 + 1, strategy, true, Difficulty.Hard).maxBytes);
      expect(clippedNumbers()).toBe(before);
      expect(Math.max(...sizes)).toBeLessThan(1400);
      // Otherwise they no longer fill it, and there are others to play.
      expect(Math.max(...sizes)).toBeGreaterThan(600);
    },
  );

  it('se puede reiniciar sin que el tick retroceda', () => {
    const host = new GameHost(2, () => 1);
    host.join();
    host.command(0, { t: 'start' });
    host.world.phase = Phase.Lost;
    host.world.tick = 500;
    host.command(0, { t: 'restart' });
    expect(host.world).toMatchObject({ tick: 500, phase: Phase.Playing });
    expect(host.world.players.size).toBe(1);
  });
});
