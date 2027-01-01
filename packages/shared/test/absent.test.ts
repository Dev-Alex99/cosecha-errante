import { describe, expect, it } from 'vitest';
import {
  Btn,
  CROPS,
  firstStock,
  Crop,
  DAY_TICKS,
  ENEMIES,
  EnemyKind,
  GameHost,
  PLAYER,
  PLOTS,
  Phase,
  Stage,
  TICK_RATE,
  decodeSnapshot,
  Difficulty,
  nightBudget,
  type Player,
  type World,
  type PlayerInput,
} from '../src/index.ts';
import { botInput } from './bot.ts';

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

function game(players: number, seed = 7, snapshotEvery = 1): GameHost {
  const host = new GameHost(snapshotEvery, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  return host;
}
const player = (host: GameHost, id: number): Player => host.world.players.get(id)!;
function place(host: GameHost, id: number, x: number, y: number): void {
  Object.assign(player(host, id).mover, { x, y });
}
function run(host: GameHost, ticks: number): void {
  for (let i = 0; i < ticks; i++) host.step();
}
/** What the coming night will spend on enemies, in nests or not, if everything that appears dies at once. */
function nightCost(host: GameHost, during: (tick: number) => void = () => {}): number {
  const w = host.world;
  w.clock = DAY_TICKS - 1;
  let cost = 0;
  host.step();
  for (let tick = 0; w.night; tick++) {
    during(tick);
    for (const e of w.enemies) {
      const def = ENEMIES[e.kind];
      if (def.family === 'parasite') cost += def.cost;
    }
    w.enemies = w.enemies.filter((e) => ENEMIES[e.kind].family === 'nest');
    w.food = 60;
    w.distance = 0;
    host.step();
  }
  return cost;
}

describe('jugador ausente', () => {
  // Those that attack: a nest does not.
  const attackers = Object.entries(EnemyKind).filter(([, kind]) => ENEMIES[kind].family !== 'nest');

  it.each(attackers)('%s no le hace daño ni va a por él', (_, kind) => {
    const host = game(2);
    place(host, 0, -250, 0);
    place(host, 1, 200, 60);
    host.setAbsent(1, true);
    const e = host.world.spawnEnemy(kind, 215, 60)!;
    // Already aiming at them when they left.
    const [state, { ticks = 0 }] = Object.entries(ENEMIES[kind].states).find(([, { ticks }]) => ticks)!;
    Object.assign(e, { state, age: ticks - 1 });
    let closest = Infinity;
    for (let i = 0; i < 10 * TICK_RATE; i++) {
      host.world.beastHp = 240;
      player(host, 0).invuln = 9;
      host.step();
      if (i > 5 * TICK_RATE) closest = Math.min(closest, Math.hypot(e.x - 200, e.y - 60));
    }
    expect(player(host, 1)).toMatchObject({ hp: PLAYER.hp, downed: false });
    expect(closest).toBeGreaterThan(60);
  });

  it('los disparos lo atraviesan y dan a quien está detrás', () => {
    const host = game(2);
    place(host, 1, 100, 60);
    place(host, 0, 130, 60);
    host.setAbsent(1, true);
    host.world.projectiles.push({
      id: 1,
      kind: 3,
      owner: 255,
      x: 80,
      y: 60,
      vx: 125,
      vy: 0,
      life: 60,
      damage: 9,
      hits: 1,
      struck: 0,
    });
    run(host, 20);
    expect(player(host, 1).hp).toBe(PLAYER.hp);
    expect(player(host, 0).hp).toBeLessThan(PLAYER.hp);
  });

  it('si se fue caído, ni se levanta solo ni le cuesta vida a la bestia hasta que vuelve', () => {
    const host = game(2);
    const { world } = host;
    Object.assign(player(host, 1), { hp: 0, downed: true, downT: PLAYER.selfReviveTicks - 1 });
    host.setAbsent(1, true);
    const before = world.beastHp;
    world.food = 90;
    run(host, 20 * TICK_RATE);
    expect(world.beastHp).toBe(before);
    // Coming back is not a free revival.
    expect(player(host, 1).downed).toBe(true);
    host.setAbsent(1, false);
    host.step();
    expect(player(host, 1).downed).toBe(false);
    expect(world.beastHp).toBe(before - PLAYER.selfReviveBeastCost);
  });

  it('no levanta a nadie ni recoge lo que cae a su lado', () => {
    const host = game(2);
    place(host, 0, 100, 60);
    place(host, 1, 105, 60);
    Object.assign(player(host, 0), { hp: 0, downed: true });
    host.setAbsent(1, true);
    host.world.pickups.push({ id: 1, crop: Crop.Corn, x: 105, y: 60, lives: [900], stays: false });
    const [corn] = host.world.stock;
    run(host, PLAYER.reviveTicks + 5);
    expect(player(host, 0).downed).toBe(true);
    expect(host.world.stock[0]).toBe(corn);
  });

  it('la noche cuesta lo mismo que si no estuviera', () => {
    const alone = nightCost(game(1));
    const host = game(4);
    for (const id of [1, 2, 3]) host.setAbsent(id, true);
    expect(nightCost(host)).toBeCloseTo(alone, -1);
    expect(nightCost(game(4))).toBeGreaterThan(alone * 3);
    const tick = host.world.spawnEnemy(EnemyKind.Tick, 250, 0)!;
    expect(tick.maxHp).toBe(ENEMIES[EnemyKind.Tick].hp);
  });

  it('irse a mitad de noche quita su parte de lo que queda, y volver la devuelve', () => {
    const whole = nightCost(game(2));
    const alone = nightCost(game(1));
    const leaves = game(2);
    const left = nightCost(leaves, (tick) => tick === 0 && leaves.setAbsent(1, true));
    expect(left).toBeCloseTo(alone, -1);
    const blinks = game(2);
    const blinked = nightCost(blinks, (tick) => {
      if (tick < 40) blinks.setAbsent(1, tick % 2 === 0);
    });
    expect(Math.abs(blinked - whole)).toBeLessThan(3);
  });

  it('si se van todos y vuelve uno, lo que queda de noche es para uno', () => {
    const host = game(2);
    const cost = nightCost(host, (tick) => {
      if (tick !== 0) return;
      for (const id of [0, 1]) host.setAbsent(id, true);
      host.setAbsent(0, false);
    });
    expect(cost).toBeCloseTo(nightCost(game(1)), -1);
    expect(nightBudget(2, 0, Difficulty.Normal)).toBe(nightBudget(2, 1, Difficulty.Normal));
  });

  it('se queda quieto donde estaba: ni camina, ni esquiva, ni obedece a inputs que llegan tarde', () => {
    const host = game(2);
    host.input(1, input({ seq: 1, mx: 127, buttons: Btn.Dash }));
    host.step();
    expect(player(host, 1)).toMatchObject({ moving: true });
    const { x, y } = player(host, 1).mover;
    host.input(1, input({ seq: 2, mx: 127, buttons: Btn.Use }));
    host.setAbsent(1, true);
    const snapshot = decodeSnapshot(host.step()!.get(1)!.snapshot);
    expect(snapshot.players[1]).toMatchObject({ absent: true, moving: false, dashT: 0 });
    expect(snapshot.players[0].absent).toBe(false);
    expect(player(host, 1).mover).toMatchObject({ x, y });
    expect(host.world.stock).toEqual(firstStock(host.world.seeds));
  });

  it('reiniciar la partida no lo hace volver', () => {
    const host = game(2);
    host.setAbsent(1, true);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect([player(host, 0).absent, player(host, 1).absent]).toEqual([false, true]);
  });
});

describe('sin nadie activo', () => {
  /** Everything a pause must not touch. The tick is also the clock of the recording. */
  const still = (host: GameHost): unknown => {
    const { tick, clock, food, beastHp, distance, plots, enemies } = host.world;
    return structuredClone({ tick, clock, food, beastHp, distance, plots, enemies });
  };

  it('el tiempo se para hasta que alguien vuelve', () => {
    const host = game(2);
    host.world.spawnEnemy(EnemyKind.Tick, 40, 0);
    host.setAbsent(0, true);
    run(host, 10);
    host.setAbsent(1, true);
    const before = still(host);
    run(host, 45 * TICK_RATE);
    expect(still(host)).toEqual(before);
    host.setAbsent(1, false);
    run(host, 10);
    expect(host.world.tick).toBe(30 - 10);
  });

  it('quien sigue conectado sin jugar recibe snapshots, sin repetir los sucesos', () => {
    const host = new GameHost(2, () => 7);
    host.join();
    host.command(0, { t: 'start' });
    host.step();
    Object.assign(host.world.players.get(0)!.mover, PLOTS[0]);
    host.input(0, input({ buttons: Btn.Interact }));
    // What is planted is told in the snapshot of an even tick: it is still waiting when the game stops.
    host.world.tick = 2;
    host.step();
    expect(host.world.events).toHaveLength(1);
    host.setAbsent(0, true);
    const paused = Array.from({ length: 30 }, () => host.step()).filter((out) => out !== null);
    expect(paused).toHaveLength(15);
    expect(paused.map((out) => decodeSnapshot(out.get(0)!.snapshot).events)).toEqual(paused.map(() => []));
    host.setAbsent(0, false);
    expect(decodeSnapshot(host.step()!.get(0)!.snapshot).events).toHaveLength(1);
  });
});

describe('una partida entera', () => {
  const stateOf = ({ clock, day, food, beastHp, distance, stock, plots, enemies }: World) =>
    structuredClone({ clock, day, food, beastHp, distance, stock, plots, enemies });

  /** Bots play to the end of the first stretch. Ten seconds into night 2, everybody loses the connection for a while. */
  function wins(players: number, awaySeconds: number | null): { won: number; reached: number } {
    let won = 0,
      reached = 0;
    for (let i = 0; i < 20; i++) {
      // Nobody reads the snapshots, and writing one costs as much as playing the tick.
      const host = game(players, i * 7919 + 1, TICK_RATE);
      const w = host.world;
      let gone = false,
        left: object[] = [];
      for (let seq = 1; w.phase === Phase.Playing && w.stretch === 0 && seq < 900 * TICK_RATE; seq++) {
        if (awaySeconds !== null && !gone && w.night && w.day === 2 && w.clock === 10 * TICK_RATE) {
          gone = true;
          for (const id of w.players.keys()) host.setAbsent(id, true);
          const state = stateOf(w);
          run(host, awaySeconds * TICK_RATE);
          left = [state, stateOf(w)];
          for (const id of w.players.keys()) host.setAbsent(id, false);
        }
        for (const p of w.players.values()) host.input(p.id, botInput(w, p, seq, 22));
        host.step();
      }
      expect(left[1]).toEqual(left[0]);
      if (gone) reached++;
      if (w.stretch > 0) won++;
    }
    return { won, reached };
  }

  it.each([1, 2, 4])(
    'con %i jugadores, irse todos 20 s en la noche 2 no cambia cuánto se gana',
    { timeout: 30_000 },
    (players) => {
      // They come back standing still, so what follows is another game and by chance one may end in another way.
      const away = wins(players, 20);
      expect(Math.abs(away.won - wins(players, null).won)).toBeLessThanOrEqual(2);
      // Whoever plays alone may lose before that night, and then nobody goes: the two games are the same one.
      expect(away.reached).toBeGreaterThanOrEqual(15);
    },
  );
});

describe('salir y volver a entrar', () => {
  it('no cura, no levanta ni cambia de sitio, y solo hay cuatro cuerpos por partida', () => {
    const host = game(1);
    place(host, 0, -200, 30);
    Object.assign(player(host, 0), { hp: 0, downed: true, downT: 50 });
    host.leave(0);
    expect(host.join(0)).toBe(0);
    expect(player(host, 0)).toMatchObject({ hp: 0, downed: true, downT: 50, mover: { x: -200, y: 30 } });

    for (let i = 0; i < 3; i++) host.join();
    for (const id of [0, 1, 2, 3]) Object.assign(player(host, id), { hp: 10 });
    for (let i = 0; i < 20; i++) {
      host.leave(i % 4);
      expect(player(host, host.join()!).hp).toBe(10);
    }
  });

  it('quien es nuevo solo recibe lo de otro si no queda un sitio sin dueño, y entonces lo de quien antes salió', () => {
    const host = game(3);
    for (const id of [0, 1, 2]) player(host, id).hp = 10 + id;
    for (const id of [2, 0, 1]) host.leave(id);
    const comes = (wish?: number): number[] => {
      const id = host.join(wish)!;
      return [id, player(host, id).hp];
    };
    // Whoever asks for a seat where there is nothing gets nothing of anybody.
    expect(comes(3)).toEqual([3, PLAYER.hp]);
    expect(comes()).toEqual([2, 12]);
    expect(comes(1)).toEqual([1, 11]);
    expect(comes()).toEqual([0, 10]);
    expect(host.join()).toBeNull();
    host.leave(3);
    host.leave(1);
    expect(comes()).toEqual([3, PLAYER.hp]);
  });

  it('quien ocupa el sitio de otro empieza su propia cuenta de bajas, y no hereda la ausencia', () => {
    const host = game(2);
    player(host, 1).kills = 12;
    host.setAbsent(1, true);
    host.leave(1);
    host.join(1);
    expect(player(host, 1)).toMatchObject({ id: 1, kills: 0, absent: false });
  });

  it('en la sala de espera y en la partida siguiente se empieza de cero', () => {
    const host = game(1);
    player(host, 0).hp = 5;
    host.world.phase = Phase.Lost;
    host.leave(0);
    host.join();
    host.command(0, { t: 'restart' });
    expect(player(host, 0).hp).toBe(PLAYER.hp);
  });
});

describe('fuera de una partida en curso', () => {
  it.each([Phase.Lobby, Phase.Won, Phase.Lost])('en la fase %i las acciones no gastan el almacén', (phase) => {
    const host = game(1);
    const w = host.world;
    w.phase = phase;
    w.plots[0].stage = Stage.Ripe;
    place(host, 0, PLOTS[0].x, PLOTS[0].y);
    const stock = [...w.stock];
    for (let seq = 1; seq <= 120; seq++) {
      host.input(0, input({ seq, buttons: Btn.Use | Btn.Interact, crop: seq % CROPS.length }));
      host.step();
    }
    expect(w.stock).toEqual(stock);
    expect(w.projectiles).toEqual([]);
  });
});
