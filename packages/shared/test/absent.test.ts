import { describe, expect, it } from 'vitest';
import {
  Btn,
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
  type Player,
  type PlayerInput,
} from '../src/index.ts';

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

function game(players: number, seed = 7): GameHost {
  const host = new GameHost(1, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.start();
  return host;
}
const player = (host: GameHost, id: number): Player => host.world.players.get(id)!;
function place(host: GameHost, id: number, x: number, y: number): void {
  Object.assign(player(host, id).mover, { x, y });
}
function run(host: GameHost, ticks: number): void {
  for (let i = 0; i < ticks; i++) host.step();
}
/** What the coming night will spend on enemies if everything that appears dies at once. */
function nightCost(host: GameHost, during: (tick: number) => void = () => {}): number {
  const w = host.world;
  w.clock = DAY_TICKS - 1;
  let cost = 0;
  host.step();
  for (let tick = 0; w.night; tick++) {
    during(tick);
    for (const e of w.enemies) cost += ENEMIES[e.kind].cost;
    w.enemies = [];
    w.food = 60;
    w.distance = 0;
    host.step();
  }
  return cost;
}

describe('jugador ausente', () => {
  it.each(Object.entries(EnemyKind))('%s no le hace daño ni va a por él', (_, kind) => {
    const host = game(2);
    place(host, 0, -250, 0);
    place(host, 1, 200, 60);
    host.setAbsent(1, true);
    const e = host.world.spawnEnemy(kind, 215, 60)!;
    // Already aiming at them when they left.
    e.windup = 1;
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
    host.world.projectiles.push({ id: 1, kind: 3, owner: 255, x: 80, y: 60, vx: 125, vy: 0, life: 60, damage: 9 });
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
    host.world.pickups.push({ id: 1, crop: Crop.Corn, x: 105, y: 60, life: 900 });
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

  it('sin nadie activo la noche no baja de la de un jugador', () => {
    const host = game(2);
    for (const id of [0, 1]) host.setAbsent(id, true);
    expect(nightCost(host)).toBeCloseTo(nightCost(game(1)), -1);
  });

  it('se queda quieto donde estaba: ni camina, ni esquiva, ni obedece a inputs que llegan tarde', () => {
    const host = game(2);
    host.input(1, input({ seq: 1, mx: 127, buttons: Btn.Dash }));
    host.step();
    expect(player(host, 1)).toMatchObject({ moving: true });
    const { x, y } = player(host, 1).mover;
    host.input(1, input({ seq: 2, mx: 127, buttons: Btn.Use }));
    host.setAbsent(1, true);
    const snapshot = decodeSnapshot(host.step()!.get(1)!);
    expect(snapshot.players[1]).toMatchObject({ absent: true, moving: false, dashT: 0 });
    expect(snapshot.players[0].absent).toBe(false);
    expect(player(host, 1).mover).toMatchObject({ x, y });
    expect(host.world.stock).toEqual([6, 3, 1]);
  });

  it('reiniciar la partida no lo hace volver', () => {
    const host = game(2);
    host.setAbsent(1, true);
    host.world.phase = Phase.Lost;
    host.restart();
    expect([player(host, 0).absent, player(host, 1).absent]).toEqual([false, true]);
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
      host.input(0, input({ seq, buttons: Btn.Use | Btn.Interact, crop: seq % 3 }));
      host.step();
    }
    expect(w.stock).toEqual(stock);
    expect(w.projectiles).toEqual([]);
  });
});
