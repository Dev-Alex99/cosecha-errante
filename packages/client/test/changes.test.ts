import { describe, expect, it, vi } from 'vitest';
import {
  BEAST,
  BED_PLOTS,
  Crop,
  ENEMIES,
  EnemyKind,
  Ev,
  PICKUP,
  PLAYER,
  PLOTS,
  Phase,
  Shot,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type GameEvent,
  type Snapshot,
  storeOf,
} from '@ce/shared';
import { CONTENT_NEWS } from '../src/alerts.ts';
import { changesBetween, type Change } from '../src/changes.ts';
import type { Act } from '../src/entities/card.ts';
import { HEART, SWALLOWS, beast } from '../src/entities/beast.ts';
import { SPOILS, cardOf } from '../src/entities/events.ts';
import { CROP_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import { aimOf } from '../src/entities/aim.ts';
import { BED, BED_EVERY, BED_NEWS, BED_OPENS } from '../src/entities/land.ts';
import { CLIMBS, COMINGS } from '../src/entities/player.ts';
import './all-cards.ts';

const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));

function game(): World {
  const w = new World(1);
  for (const id of [0, 1]) w.addPlayer(id);
  w.start();
  // The beds of the second one open in the first tick.
  w.step();
  w.plots.forEach((plot) => (plot.stage = Stage.Empty));
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  Object.assign(w.players.get(1)!.mover, { x: -200, y: 40 });
  return w;
}

/** Everything that changes while it lives, sent every two ticks. */
function live(w: World, ticks: number): (Change & { tick: number })[] {
  const all: (Change & { tick: number })[] = [];
  let a = see(w);
  for (let i = 0; i < ticks; i += 2) {
    w.events = [];
    w.step();
    w.step();
    const b = see(w);
    for (const change of changesBetween(a, b)) all.push({ ...change, tick: b.tick });
    a = b;
  }
  return all;
}
/** After doing that at once. */
function after(w: World, change: (w: World) => void): Change[] {
  const a = see(w);
  w.events = [];
  change(w);
  return changesBetween(a, see(w));
}
/** By its name: two acts may say the same. */
const NAMES = new Map<Act, string>([
  ...Object.entries({ ...COMINGS, ...beast }).map(([name, act]) => [act, name] as const),
  ...Object.entries(CROP_CARDS[Crop.Chili].pickup).map(([name, act]) => [act as Act, name] as const),
  [SHOT_CARDS[Shot.Spit].spent, 'spent'],
  [SHOT_CARDS[Shot.HardKernel].through!, 'through'],
]);
const acts = (some: Change[]): (string | undefined)[] => some.map(({ act }) => NAMES.get(act));

it('sin nada nuevo no cambia nada', () => {
  const w = game();
  expect(after(w, () => {})).toEqual([]);
});

it('un enemigo nace una vez, con su número y donde está', () => {
  const w = game();
  let id = 0;
  const [born, ...rest] = after(w, () => (id = w.spawnEnemy(EnemyKind.Wasp, 90, 20)!.id));
  expect(born).toMatchObject({ born: id, x: 90, y: 20, a: EnemyKind.Wasp });
  expect(rest).toEqual([]);
  expect(live(w, 8).filter((change) => change.born !== undefined)).toEqual([]);
});

describe('lo que hay en el suelo', () => {
  it('cae, avisa cinco segundos antes y se pierde, una vez cada cosa', () => {
    const w = game();
    // Nobody can go for it.
    w.stock.fill(4);
    const a = see(w);
    w.dropPickup(Crop.Chili, 150, 0);
    expect(acts(changesBetween(a, see(w)))).toEqual(['drop']);
    const start = w.tick;
    const seen = live(w, PICKUP.life + 20).filter(({ a }) => a === Crop.Chili);
    expect(acts(seen)).toEqual(['expiring', 'lost']);
    const [warned, gone] = seen.map(({ tick }) => tick - start);
    expect(Math.abs(warned - PICKUP.life * 0.8)).toBeLessThanOrEqual(5);
    expect(Math.abs(gone - PICKUP.life)).toBeLessThanOrEqual(2);
  });

  it('lo que deja un jefe salta y se anuncia una sola vez, donde ha caído', () => {
    for (const kind of [EnemyKind.EmberColossus, EnemyKind.WhiteHunger]) {
      const w = game();
      const boss = w.spawnEnemy(kind, 150, 0)!;
      const all = after(w, () => w.killEnemy(boss));
      const heaps = all.filter(({ act }) => act === SPOILS.heap);
      expect(heaps).toHaveLength(w.pickups.length);
      expect(new Set(heaps.map(({ a }) => a))).toEqual(new Set(w.seeds));
      expect(all.filter(({ act }) => act === SPOILS.boss)).toMatchObject([{ x: 150, y: 0 }]);
      expect(acts(all)).not.toContain('drop');
    }
  });

  it('lo que cae lejos de un jefe que muere, o junto a otro cualquiera, cae como siempre', () => {
    const w = game();
    const boss = w.spawnEnemy(EnemyKind.WhiteHunger, 150, 0)!;
    const far = after(w, () => {
      w.killEnemy(boss);
      w.dropPickup(Crop.Chili, -150, 0);
    });
    expect(acts(far)).toContain('drop');
    const wasp = w.spawnEnemy(EnemyKind.Wasp, 0, 100)!;
    const near = after(w, () => {
      w.killEnemy(wasp);
      w.dropPickup(Crop.Chili, 0, 100);
    });
    expect(acts(near)).toContain('drop');
    expect(near.some(({ act }) => act === SPOILS.heap || act === SPOILS.boss)).toBe(false);
  });

  it('si alguien lo recoge, aunque sea al final, no se pierde', () => {
    const w = game();
    w.stock.fill(0);
    w.dropPickup(Crop.Chili, 150, 0);
    w.pickups[0].lives = [2];
    Object.assign(w.players.get(0)!.mover, { x: 150, y: 0 });
    expect(acts(live(w, 6))).not.toContain('lost');
    expect(w.stock[Crop.Chili]).toBe(1);
  });

  it('en un montón, lo que se junta, lo que avisa y lo que se pierde se cuenta cada vez', () => {
    const w = game();
    w.stock.fill(4);
    vi.spyOn(w, 'random').mockReturnValue(0.5);
    w.dropPickup(Crop.Chili, 150, 0);
    w.dropPickup(Crop.Chili, 150, 0);
    expect(acts(after(w, () => w.dropPickup(Crop.Chili, 150, 0)))).toEqual(['joins']);
    const [heap] = w.pickups;
    heap.lives = [PICKUP.last + 1, 900, 900];
    const seen = live(w, PICKUP.last + 8).filter(({ a }) => a === Crop.Chili);
    expect(acts(seen)).toEqual(['expiring', 'lost']);
    expect(heap.lives).toHaveLength(2);
  });

  it('coger parte de un montón no es perderla', () => {
    const w = game();
    w.stock = storeOf(0, 3, 0);
    w.dropPickup(Crop.Chili, 150, 0);
    w.dropPickup(Crop.Chili, 150, 0);
    w.pickups[0].lives = [90, 90];
    const { barn } = w.shell();
    w.stock[Crop.Corn] = barn - 4;
    Object.assign(w.players.get(0)!.mover, w.pickups[0]);
    expect(acts(after(w, () => w.step()))).toEqual([]);
    expect(w.pickups[0].lives).toHaveLength(1);
  });
});

describe('un disparo', () => {
  const shoot = (w: World, kind: typeof Shot.Spit | typeof Shot.Bomb): void =>
    void w.projectiles.push({
      id: 900,
      kind,
      owner: 255,
      x: 90,
      y: 0,
      vx: 0,
      vy: 0,
      life: 6,
      damage: 1,
      hits: 1,
      struck: 0,
    });

  it('que se acaba en el aire se nota, y el que cae tiene su suceso', () => {
    const w = game();
    shoot(w, Shot.Spit);
    expect(acts(live(w, 12))).toEqual(['spent']);
    shoot(w, Shot.Bomb);
    expect(live(w, 12)).toEqual([]);
  });

  it('no es que haya dado a alguien porque a la vez otro diera lejos', () => {
    const w = game();
    shoot(w, Shot.Spit);
    w.projectiles[0].life = 2;
    const a = see(w);
    w.step();
    w.emit(Ev.PlayerHurt, -200, 0, 0);
    w.step();
    expect(acts(changesBetween(a, see(w)))).toEqual(['spent']);
  });

  it('que da a alguien no se ha perdido', () => {
    const w = game();
    shoot(w, Shot.Spit);
    w.projectiles[0].life = 2;
    Object.assign(w.players.get(0)!.mover, { x: 90, y: 0 });
    expect(live(w, 4)).toEqual([]);
  });
});

describe('un grano que atraviesa', () => {
  /** Straight to the right from there, with an enemy that does not move at each of those places. */
  const cross = (from: number, hits: number, enemies: number[], kind: EnemyKind = EnemyKind.Tick, up = 0) => {
    const w = game();
    w.enemies = [];
    const foes = enemies.map((x) => Object.assign(w.spawnEnemy(kind, x, 100)!, { hp: 900 }));
    const step = w.step.bind(w);
    let left = false;
    w.step = () => {
      // Between two pieces of news, as whoever presses the key does.
      if (!left)
        w.launch({ kind: Shot.HardKernel, owner: 0, x: from, y: 100 + up, vx: 380, vy: 0, life: 15, damage: 11, hits });
      left = true;
      foes.forEach((e, i) => Object.assign(e, { x: enemies[i], y: 100, kx: 0, ky: 0 }));
      step();
    };
    Object.assign(w.players.get(0)!.mover, { x: from, y: 100 + up });
    return live(w, 16).filter(({ act }) => act === SHOT_CARDS[Shot.HardKernel].through);
  };

  it('se ve salir una vez, por el otro lado y hacia donde iba', () => {
    for (const from of [-60, -48, -20, -8]) {
      const [out, ...rest] = cross(from, 2, [0]);
      expect([from, rest]).toEqual([from, []]);
      expect(out.x).toBeCloseTo(ENEMIES[EnemyKind.Tick].radius, 0);
      expect(out.y).toBeCloseTo(100, 0);
      expect(aimOf(out.a)).toBeCloseTo(0, 1);
    }
  });

  it('solo sale de quien ha alcanzado, y no de otro al que hieren a la vez', () => {
    const w = game();
    const start = { x: -60, y: 100 };
    Object.assign(w.players.get(0)!.mover, start);
    const news = (at: number, hit: number, first: boolean, type: number = Ev.Hit): unknown[] => {
      w.projectiles = [];
      const shot = { kind: Shot.HardKernel, owner: 0, ...start, vx: 380, vy: 0, life: 15, damage: 11, hits: 2 };
      if (!first) w.launch(shot);
      const a = see(w);
      if (first) w.launch(shot);
      w.projectiles[0].x = at;
      w.events = [];
      w.emit(type, hit, 100, 11, EnemyKind.Tick);
      return acts(changesBetween(a, see(w)));
    };
    for (const first of [true, false]) {
      expect([first, news(-20, -40, first)]).toEqual([first, ['through']]);
      // Also when a layer has taken almost all of the blow.
      expect(news(-20, -40, first, Ev.Dull)).toEqual(['through']);
      expect(news(-20, -40, first, Ev.Water)).toEqual([]);
      // Behind whoever fires, and where it has not got to.
      expect([first, news(-20, -80, first)]).toEqual([first, []]);
      expect([first, news(-20, 10, first)]).toEqual([first, []]);
    }
  });

  it('por alto que le dé a la Reina, sale a esa altura', () => {
    const w = game();
    w.launch({ kind: Shot.HardKernel, owner: 0, x: -60, y: 30, vx: 380, vy: 0, life: 15, damage: 11, hits: 2 });
    const [out, ...rest] = after(w, () => {
      w.projectiles[0].x = -20;
      w.emit(Ev.Hit, 0, 100, 11, EnemyKind.NestQueen);
    });
    expect([out.act, out.y, rest]).toEqual([SHOT_CARDS[Shot.HardKernel].through, 30, []]);
  });

  it('en el último no sale, ni en un nido, ni del que pasa de largo', () => {
    expect(cross(-60, 2, [0, 50])).toHaveLength(1);
    expect(cross(-60, 1, [0])).toEqual([]);
    expect(cross(-60, 2, [0], EnemyKind.Nest)).toEqual([]);
    expect(cross(-60, 2, [0], EnemyKind.Tick, 25)).toEqual([]);
  });
});

it('quien llega, se va, pierde la conexión y vuelve', () => {
  const w = game();
  const seen = (change: () => void): unknown[] => after(w, change).map(({ act, a }) => [NAMES.get(act), a]);
  // By day, whoever comes brings a nest, and the names here are only of players.
  expect(seen(() => w.addPlayer(2))).toEqual([
    ['join', 2],
    [undefined, EnemyKind.Nest],
  ]);
  expect(seen(() => w.setAbsent(2, true))).toEqual([['lost', 2]]);
  expect(seen(() => w.setAbsent(2, false))).toEqual([['back', 2]]);
  expect(seen(() => w.removePlayer(2))).toEqual([['leave', 2]]);
});

it('en la sala, las hojas de quien llega saltan donde se sube a la bestia', () => {
  const w = new World(1);
  w.addPlayer(0);
  const [{ x, a }] = after(w, () => w.addPlayer(1));
  expect([x, a]).toEqual([CLIMBS, 1]);
});

describe('la bestia', () => {
  it('echa a andar cuando vuelve a tener comida', () => {
    const w = game();
    expect(acts(after(w, () => (w.food = 0)))).toEqual([]);
    expect(acts(after(w, () => (w.food = 30)))).toEqual(['go']);
  });

  it('se nota cuando se pone contenta y cuando deja de estarlo, y también al empezar', () => {
    const w = game();
    const sad = after(w, () => (w.content = false));
    expect([acts(sad), sad[0].act.beast]).toEqual([['sigh'], 'sigh']);
    const again = after(w, () => (w.content = true));
    expect([acts(again), again[0].act.beast]).toEqual([['pleased'], 'pleased']);
    expect(again[0].act.after).toBe(SWALLOWS);
    // What it was given did it, and that is what is said: neither that it starts so nor that it is over.
    expect([sad, again].map(([{ tip }]) => tip)).toEqual([undefined, CONTENT_NEWS]);
    expect(acts(after(w, () => {}))).toEqual([]);
    const fresh = new World(1);
    fresh.addPlayer(0);
    expect(acts(after(fresh, () => {}))).toEqual([]);
    const start = after(fresh, () => fresh.start());
    expect(acts(start)).toContain('pleased');
    expect(start.filter(({ tip }) => tip)).toEqual([]);
    // One that did not start so would not look it.
    const hungry = new World(1);
    hungry.addPlayer(0);
    const sadStart = after(hungry, () => {
      hungry.start();
      hungry.content = false;
    });
    expect(acts(sadStart)).not.toContain('pleased');
    // Once it is over, nothing changes.
    expect(acts(after(w, () => (w.phase = Phase.Won)))).toEqual([]);
    const over = game();
    over.content = false;
    expect(acts(after(over, () => Object.assign(over, { content: true, phase: Phase.Won })))).toEqual([]);
  });

  it('comer poco a poco alrededor del umbral no la hace cambiar una y otra vez', () => {
    const w = game();
    w.enemies = [];
    w.food = BEAST.content + 1;
    const all: (string | undefined)[] = [];
    for (let i = 0; i < 40; i++) {
      if (w.food < BEAST.content - 2) w.food += 4;
      all.push(...acts(live(w, 10)));
    }
    expect(all).toEqual([]);
  });

  it('se nota cuando recupera vida, y no cuando estaba entera', () => {
    const w = game();
    expect(acts(after(w, () => (w.beastHp = 100)))).toEqual(['pain']);
    const healed = after(w, () => (w.beastHp += 4));
    expect(acts(healed)).toEqual(['heal']);
    // What it was given is still on its way to its mouth.
    // Over its heart, and not behind it.
    expect(healed[0].y).toBe(HEART);
    expect(healed[0].act.after).toBe(SWALLOWS);
    expect(acts(after(w, () => {}))).toEqual([]);
  });

  it('se queja de levantar a quien está solo, y no del hambre ni otra vez de un golpe que ya se ve', () => {
    const w = game();
    expect(acts(after(w, () => w.hurtBeast(20)))).toEqual(['pain']);
    const bite = (): void => {
      w.hurtBeast(20);
      w.emit(Ev.HeartHurt, 0, 0, 0);
    };
    expect(after(w, bite)).toEqual([]);
    Object.assign(w, { food: 0, content: false });
    expect(live(w, 60)).toEqual([]);
  });
});

it('la cabeza de la bestia acompaña a lo que le pasa', () => {
  const card = (type: GameEvent['type'], a = 0): Act => cardOf({ type, x: 0, y: 0, a, target: 0 });
  expect(
    [beast.go, beast.pain, card(Ev.Feed), card(Ev.HeartHurt), card(Ev.Plant)].map((act: Act) => act.beast),
  ).toEqual(['go', 'pain', 'eat', 'pain', undefined]);
  // Each crop does something else to it, and sounds different.
  const meals = Object.values(Crop).map((crop) => card(Ev.Feed, crop));
  expect(new Set(meals.map(({ beast: reaction }) => reaction)).size).toBe(meals.length);
  expect(new Set(meals.map(({ sound }) => sound)).size).toBe(meals.length);
});

it('otra partida no es un cambio de la anterior', () => {
  const w = game();
  w.spawnEnemy(EnemyKind.Tick, 200, 0);
  w.dropPickup(Crop.Corn, 100, 0);
  w.hurtPlayer(w.players.get(0)!, PLAYER.hp);
  w.phase = Phase.Lost;
  const a = see(w);
  const next = game();
  next.spawnEnemy(EnemyKind.Wasp, 200, 0);
  next.tick = w.tick + 2;
  // Only that the new one starts well, and its own beds, that open in front of everybody.
  const all = changesBetween(a, see(next)).filter(({ act }) => act.sound !== BED_OPENS.sound);
  expect(acts(all)).toEqual(['pleased']);
});

describe('los bancales que se abren', () => {
  const teamOf = (players: number): World => {
    const w = new World(1);
    for (let id = 0; id < players; id++) w.addPlayer(id);
    return w;
  };
  const opened = (all: Change[]) => all.filter(({ act }) => act.sound === BED_OPENS.sound);
  const starts = (w: World): Change[] =>
    after(w, () => {
      w.start();
      w.step();
    });

  it('al empezar, uno tras otro, y el primero dice desde cuál', () => {
    const all = opened(starts(teamOf(4)));
    expect(all.map(({ act }) => act.after)).toEqual([0, 1, 2].map((i) => i * BED_EVERY));
    // In the middle of each one.
    expect(all.map(({ x, y }) => ({ x, y }))).toEqual([13, 16, 19].map((i) => PLOTS[i]));
    expect(all.map(({ beds }) => beds)).toEqual([4, undefined, undefined]);
    expect(opened(starts(teamOf(1)))).toEqual([]);
    // At the start nobody has to be told: they are all looking.
    expect(starts(teamOf(4)).flatMap(({ news }) => news ?? [])).toEqual([]);
  });

  it('solo los nuevos cuando entra alguien, y ninguno cuando se va', () => {
    const w = teamOf(2);
    w.start();
    w.step();
    let all: Change[] = [];
    const comes = (id: number): Change[] => {
      all = after(w, () => {
        w.addPlayer(id);
        w.step();
      });
      return opened(all);
    };
    const [third, ...rest] = comes(2);
    expect(rest).toEqual([]);
    expect(third).toMatchObject({ beds: 15 / BED_PLOTS, ...PLOTS[16] });
    // It is said once there is nothing left to see.
    expect(all.filter(({ news }) => news).map(({ act, news }) => [news, act.after])).toEqual([[[BED_NEWS], BED.lasts]]);
    expect(
      opened(
        after(w, () => {
          w.removePlayer(2);
          w.step();
        }),
      ),
    ).toEqual([]);
    expect(comes(2)).toEqual([]);
  });

  it('otra partida empieza con los de siempre, y los demás se vuelven a abrir', () => {
    const w = teamOf(4);
    w.start();
    w.step();
    w.phase = Phase.Lost;
    const before = see(w);
    const again = teamOf(3);
    again.start();
    again.step();
    expect(opened(changesBetween(before, see(again)))).toHaveLength(2);
    // The end of a game opens nothing.
    expect(opened(changesBetween(see(again), before))).toEqual([]);
  });
});
