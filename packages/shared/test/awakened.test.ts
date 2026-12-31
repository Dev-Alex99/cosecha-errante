import { describe, expect, it } from 'vitest';
import { LOOSE } from '../src/content/enemies/states.ts';
import {
  AWAKENED,
  Awakened,
  BEAST,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  PLAYER,
  Parasite,
  World,
  sec,
} from '../src/index.ts';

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

function run(w: World, ticks: number): void {
  for (let i = 0; i < ticks; i++) w.step();
}

describe('una planta despierta', () => {
  const awake = Object.values(Awakened);

  it.each(awake)('la %i va al corazón si no hay nadie cerca, y lo deja cuando alguien se acerca', (kind) => {
    const w = playing();
    standOn(w, -250, 0);
    const e = w.spawnEnemy(kind, 100, 0)!;
    const { beastHp } = w;
    let ticks = 0;
    while (w.beastHp === beastHp && ticks++ < sec(20)) w.step();
    expect(w.beastHp).toBe(beastHp - AWAKENED.bite);
    standOn(w, e.x + 60, e.y);
    run(w, sec(1));
    expect(['loose', 'gnaw']).not.toContain(e.state);
  });

  it.each(awake)('la %i anda a su paso, avisa antes de cada mordisco y deja un respiro entre dos', (kind) => {
    const w = playing();
    standOn(w, -250, 0);
    const e = w.spawnEnemy(kind, 100, 0)!;
    const speed = w.defOf(e).speed / sec(1);
    const bites: number[] = [];
    let warned = 0;
    for (let i = 0; i < sec(20); i++) {
      const x = e.x;
      w.events.length = 0;
      w.food = 50;
      w.beastHp = 200;
      w.step();
      expect(['loose', 'gnaw']).toContain(e.state);
      expect(x - e.x).toBeLessThanOrEqual(speed + 1e-9);
      if (e.state === 'gnaw') warned++;
      if (!w.events.some((v) => v.type === Ev.HeartHurt)) continue;
      expect(warned).toBeGreaterThanOrEqual(LOOSE.gnaw.ticks);
      warned = 0;
      bites.push(i);
    }
    const waits = bites.slice(1).map((tick, i) => tick - bites[i]);
    expect(waits.length).toBeGreaterThan(2);
    for (const wait of waits) expect(wait).toBeGreaterThanOrEqual(sec(0.8) + LOOSE.gnaw.ticks);
  });

  it('acaba el golpe que ha empezado aunque se quede sola', () => {
    const w = playing();
    standOn(w, -250, 0);
    const e = w.spawnEnemy(EnemyKind.Pumpkin, 100, 0)!;
    e.state = 'raise';
    w.step();
    expect(e.state).toBe('raise');
  });

  it.each(awake)('la %i no toca el corazón mientras alguien la atiende', (kind) => {
    const w = playing();
    const e = w.spawnEnemy(kind, 100, 0)!;
    const { beastHp } = w;
    for (let i = 0; i < sec(10); i++) {
      const p = w.players.get(0)!;
      Object.assign(p, { hp: PLAYER.hp });
      standOn(w, e.x + 40, e.y);
      w.food = 50;
      w.step();
      expect(e.state).not.toBe('loose');
    }
    expect(w.beastHp).toBe(beastHp);
  });
});

describe('lo que duele un mordisco en el corazón', () => {
  /** What the first bite of that enemy takes, with that many who play and one more who has lost the connection. */
  function firstBite(kind: EnemyKind, difficulty: Difficulty, players: number): number {
    const w = new World(7);
    w.setDifficulty(difficulty);
    for (let id = 0; id <= players; id++) w.addPlayer(id);
    w.start();
    w.setAbsent(players, true);
    for (const { mover } of w.players.values()) Object.assign(mover, { x: -250, y: 0 });
    w.enemies = [];
    w.spawnEnemy(kind, 60, 0);
    for (let i = 0; i < sec(10) && !w.events.some(({ type }) => type === Ev.HeartHurt); i++) {
      w.events.length = 0;
      w.step();
    }
    return BEAST.hp - w.beastHp;
  }

  it.each([
    [Awakened.Corn, AWAKENED.bite],
    [Parasite.Tick, ENEMIES[Parasite.Tick].damage],
  ])('el del %i se reparte en la normal entre los que están, y en la alta es siempre entero', (kind, whole) => {
    const bites = (difficulty: Difficulty): number[] => [1, 2, 3, 4].map((n) => firstBite(kind, difficulty, n) / whole);
    const [alone, ...team] = bites(Difficulty.Normal);
    expect(alone).toBe(1);
    team.forEach((bite, i) => expect(bite).toBeCloseTo(1 / (i + 2), 2));
    expect(bites(Difficulty.Hard)).toEqual([1, 1, 1, 1]);
  });
});
