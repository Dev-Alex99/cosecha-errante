import { describe, expect, it, onTestFinished } from 'vitest';
import {
  BOMB,
  Btn,
  CHILI_CONE,
  CORN_SHOT,
  CROPS,
  Crop,
  DT,
  Did,
  ENEMIES,
  EnemyKind,
  PLAYER,
  TICK_RATE,
  UPGRADES,
  Upgrade,
  World,
  computeStats,
  createMover,
  stepMover,
  type PlayerInput,
  type PlayerStats,
} from '../src/index.ts';

const input = (o: Partial<PlayerInput>): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 0,
  ay: -90,
  buttons: 0,
  crop: 0,
  ...o,
});

/** For the rest of the test, that is what the upgrade of the tests does. */
function tryOut(stats: Partial<PlayerStats>): void {
  const trial = UPGRADES[Upgrade.Trial],
    before = trial.stats;
  onTestFinished(() => void (trial.stats = before));
  trial.stats = stats;
}

describe('the statistics of a player', () => {
  it('without upgrades are the numbers of the game', () => {
    const { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown } = PLAYER;
    const moves = { speed, dashSpeed, dashTicks, dashCooldown, fireCooldown, useCooldown };
    const [{ damage: kernelDamage }, { burnTicks }, { radius: bombRadius }] = [CORN_SHOT, CHILI_CONE, BOMB];
    expect(computeStats([])).toEqual({ ...moves, kernelDamage, burnTicks, bombRadius });
  });

  it('change only in what the upgrade says, and ticks stay whole: the client gets them as whole numbers', () => {
    expect(computeStats([Upgrade.Trial])).toEqual({
      ...computeStats([]),
      speed: PLAYER.speed * 1.15,
      fireCooldown: 6,
    });
    const many = computeStats(Array.from({ length: 50 }, () => Upgrade.Trial));
    expect(many.fireCooldown).toBe(1);
  });

  it('counted in ticks are whole whatever the upgrade changes', () => {
    tryOut(Object.fromEntries(Object.keys(computeStats([])).map((name) => [name, 0.77])));
    const { speed, dashSpeed, bombRadius, ...whole } = computeStats([Upgrade.Trial]);
    expect([speed, dashSpeed, bombRadius]).toEqual([PLAYER.speed, PLAYER.dashSpeed, BOMB.radius].map((n) => n * 0.77));
    const ticks = { dashTicks: 5, dashCooldown: 21, fireCooldown: 6, useCooldown: 12, burnTicks: 46 };
    expect(whole).toEqual({ ...ticks, kernelDamage: 8 });
  });

  it('are what the movement obeys, each one in its place', () => {
    const stats: PlayerStats = {
      ...computeStats([]),
      speed: 60,
      dashSpeed: 300,
      dashTicks: 4,
      dashCooldown: 23,
      fireCooldown: 5,
      useCooldown: 11,
    };
    const m = createMover(-200, 0);
    const steps: number[] = [];
    const when: Record<keyof typeof Did, number[]> = { Dash: [], Fire: [], Use: [] };
    for (let t = 0; t < 24; t++) {
      const { x } = m;
      const did = stepMover(m, input({ mx: 127, buttons: Btn.Dash | Btn.Fire | Btn.Use }), stats, true);
      steps.push(Math.round((m.x - x) * TICK_RATE));
      for (const name of ['Dash', 'Fire', 'Use'] as const) if (did & Did[name]) when[name].push(t);
    }
    expect(when).toEqual({ Dash: [0, 23], Fire: [0, 5, 10, 15, 20], Use: [0, 11, 22] });
    expect(steps).toEqual([...Array(4).fill(300), ...Array(19).fill(60), 300]);
  });

  it('are those of each one: whoever took the upgrade runs and shoots more, and nobody else does', () => {
    const w = new World(1);
    const [fast, plain] = [w.addPlayer(0), w.addPlayer(1)];
    fast.offer = [Upgrade.Trial];
    w.takeUpgrade(0, Upgrade.Trial);
    for (const p of [fast, plain]) Object.assign(p.mover, { x: -100, y: 60 });
    const shots = [0, 0];
    for (let t = 0; t < TICK_RATE; t++)
      for (const p of [fast, plain]) {
        const { length } = w.projectiles;
        w.applyInput(p.id, input({ mx: 127, buttons: Btn.Fire }));
        shots[p.id] += w.projectiles.length - length;
      }
    expect(plain.mover.x).toBeCloseTo(-100 + PLAYER.speed, 5);
    expect(fast.mover.x).toBeCloseTo(-100 + PLAYER.speed * 1.15, 5);
    expect(shots).toEqual([5, 4]);
  });
});

describe('a weapon', () => {
  /** Two players, of whom only the first has the upgrade, with some of each crop and nobody else around. */
  function armed(stats: Partial<PlayerStats>): World {
    tryOut(stats);
    const w = new World(1);
    for (const id of [0, 1]) Object.assign(w.addPlayer(id).mover, { x: -100, y: 60 });
    w.players.get(0)!.upgrades = [Upgrade.Trial];
    w.start();
    w.enemies = [];
    w.stock.fill(9);
    return w;
  }
  const use = (w: World, id: number, crop: number): void =>
    w.applyInput(id, input({ ax: 0, ay: 60, buttons: Btn.Use, crop }));
  /** A tick that stays where it is put, that far in front of them. */
  const foe = (w: World, ahead: number) => Object.assign(w.spawnEnemy(EnemyKind.Tick, -100 + ahead, 60)!, { hp: 900 });

  it('of corn hits with the damage of whoever fires it', () => {
    const w = armed({ kernelDamage: 2 });
    const damages = [0, 1].map((id) => {
      w.projectiles = [];
      use(w, id, Crop.Corn);
      return w.projectiles.map(({ damage }) => damage);
    });
    const { pellets, damage } = CORN_SHOT;
    expect(damages).toEqual([Array(pellets).fill(damage * 2), Array(pellets).fill(damage)]);
    const [{ mover, aim }, stats] = [w.players.get(0)!, w.statsOf(0)];
    // What the client shows without waiting.
    const shown = CROPS[Crop.Corn].volley!({ mover, aim }, { ax: 0, ay: 60 }, stats);
    expect(shown.map(({ damage }) => damage)).toEqual(damages[0]);
  });

  it('of chilli burns for as long as whoever fires it says, and another flame does not cut it short', () => {
    const w = armed({ burnTicks: 1.5 });
    const burnt = foe(w, 40);
    use(w, 1, Crop.Chili);
    expect(burnt.burn).toBe(CHILI_CONE.burnTicks);
    use(w, 0, Crop.Chili);
    expect(burnt.burn).toBe(CHILI_CONE.burnTicks * 1.5);
    w.step();
    w.players.get(1)!.mover.useCd = 0;
    use(w, 1, Crop.Chili);
    expect(burnt.burn).toBe(CHILI_CONE.burnTicks * 1.5 - 1);
  });

  it('of pumpkin reaches as far as whoever threw it says, and as usual if they are gone', () => {
    const reach = (id: number, gone = false): boolean => {
      const w = armed({ bombRadius: 1.2 });
      use(w, id, Crop.Pumpkin);
      const { flight } = BOMB,
        far = BOMB.radius + ENEMIES[EnemyKind.Tick].radius + 5;
      for (let t = 1; t < flight; t++) w.step();
      const [{ x, y, vx, vy }] = w.projectiles;
      w.enemies = [];
      const hit = foe(w, 0);
      Object.assign(hit, { x: x + vx * DT, y: y + vy * DT + far });
      if (gone) w.removePlayer(id);
      w.step();
      return hit.hp < 900;
    };
    expect([reach(0), reach(1), reach(0, true)]).toEqual([true, false, false]);
  });
});

describe('an upgrade', () => {
  it('is only taken by whoever was offered it, and once', () => {
    const w = new World(1);
    const [p, other] = [w.addPlayer(0), w.addPlayer(1)];
    w.takeUpgrade(0, Upgrade.Trial);
    expect(p.upgrades).toEqual([]);
    p.offer = [Upgrade.Trial];
    w.takeUpgrade(1, Upgrade.Trial);
    w.takeUpgrade(3, Upgrade.Trial);
    w.takeUpgrade(0, 254 as never);
    expect([p.upgrades, other.upgrades]).toEqual([[], []]);
    w.takeUpgrade(0, Upgrade.Trial);
    w.takeUpgrade(0, Upgrade.Trial);
    expect([p.upgrades, p.offer, other.upgrades]).toEqual([[Upgrade.Trial], [], []]);
  });

  it('stays in the game with the body of who left', () => {
    const w = new World(1);
    w.addPlayer(0).offer = [Upgrade.Trial];
    w.addPlayer(1);
    w.start();
    w.takeUpgrade(0, Upgrade.Trial);
    w.removePlayer(0);
    expect(w.addPlayer(2).upgrades).toEqual([Upgrade.Trial]);
    expect(w.addPlayer(3).upgrades).toEqual([]);
  });
});
