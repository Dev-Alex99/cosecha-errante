import { describe, expect, it } from 'vitest';
import {
  BEAST,
  Deed,
  ENEMIES,
  EnemyKind,
  Leg,
  Phase,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  World,
  type Snapshot,
} from '@ce/shared';
import { SWALLOWS } from '../src/entities/beast.ts';
import { ARRIVED, Onward, Swallowed, createDeed, deedAt, moodOf, stateAt, stepsAt } from '../src/render/moment.ts';
import { ONWARD } from '../src/entities/pass.ts';

const EVERY = 2;

/** A tick bites the heart, as the server lives it and as the snapshots, one every two ticks, tell it. */
function bites(offset: number) {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  const { id } = w.spawnEnemy(EnemyKind.Tick, 30, 0)!;
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  const lived: { state: string; age: number }[] = [];
  const snapshots: Snapshot[] = [];
  for (let tick = 0; tick < sec(3); tick++) {
    const [{ state, age }] = w.enemies;
    lived.push({ state, age });
    if (tick % EVERY === offset) snapshots.push(decodeSnapshot(encodeSnapshot(w)));
    w.step();
  }
  return { lived, snapshots, id };
}

describe('lo que hace un enemigo en el momento que se dibuja', () => {
  it.each([0, 1])('es lo que hacía entonces, tick a tick y con decimales (envíos en tick %i)', (offset) => {
    const { lived, snapshots, id } = bites(offset);
    for (let i = 1; i < snapshots.length; i++) {
      const [a, b] = [snapshots[i - 1], snapshots[i]];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const tick = a.tick + t * EVERY;
        const then = lived[Math.floor(tick)];
        expect(stateAt({ a, b, t }, b.enemies.get(id)!, { state: '', age: 0 })).toEqual({
          state: then.state,
          age: then.age + (tick % 1),
        });
      }
    }
    expect(new Set(lived.map(({ state }) => state))).toEqual(new Set(Object.keys(ENEMIES[EnemyKind.Tick].states)));
  });

  it('del que acaba de nacer es lo primero que hace', () => {
    const { snapshots, id } = bites(0);
    const [a, b] = snapshots;
    a.enemies.clear();
    expect(stateAt({ a, b, t: 0.1 }, { ...b.enemies.get(id)!, age: 1 }, { state: '', age: 0 })).toEqual({
      state: 'walk',
      age: 0,
    });
  });
});

describe('lo que hace un jugador en el momento que se dibuja', () => {
  it.each([0, 1])('es lo que hacía entonces, tick a tick y con decimales (envíos en tick %i)', (offset) => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    const player = w.players.get(0)!;
    const lived: { deed: Deed; age: number }[] = [];
    const snapshots: Snapshot[] = [];
    for (let tick = 0; tick < 40; tick++) {
      // Another one every eleven ticks, so that some start between two news.
      if (tick % 11 === 5) w.begin(player, tick % 2 ? Deed.Fire : Deed.Plant);
      lived.push({ deed: player.deed, age: w.tick - player.deedAt });
      if (tick % EVERY === offset) snapshots.push(decodeSnapshot(encodeSnapshot(w)));
      w.step();
    }
    const out = createDeed();
    for (let i = 4; i < snapshots.length; i++) {
      const [a, b] = [snapshots[i - 1], snapshots[i]];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const now = a.tick + t * (b.tick - a.tick);
        const { deed, age } = lived[Math.floor(now)];
        deedAt({ a, b, t }, b.players[0], out);
        expect({ now, deed: out.deed }).toEqual({ now, deed });
        expect(out.age).toBeCloseTo(age + now - Math.floor(now));
        expect(now - out.start).toBeCloseTo(out.age);
      }
    }
  });
});

describe('la bestia en el momento que se dibuja', () => {
  const see = (change: object): Snapshot => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    Object.assign(w, change);
    return decodeSnapshot(encodeSnapshot(w));
  };

  it('está de un humor o de otro según lo que ha comido y cómo va la partida', () => {
    expect([90, 50, 10, 0].map((food) => moodOf(see({ food, content: false }), false))).toEqual([
      'trot',
      'walk',
      'hungry',
      'stop',
    ]);
    // Content, until it is well fed or looks for something to eat.
    expect([90, 50, 10, 0].map((food) => moodOf(see({ food, content: true }), false))).toEqual([
      'trot',
      'content',
      'hungry',
      'stop',
    ]);
    // In a hurry it runs, fed or not, but never without food.
    expect([90, 10, 0].map((food) => moodOf(see({ food }), true))).toEqual(['run', 'run', 'stop']);
    // Faster, but only because of what it is still swallowing: that is no trot.
    expect([90, 50, 10].map((food) => moodOf(see({ food, haste: 30, content: false }), false))).toEqual([
      'trot',
      'walk',
      'hungry',
    ]);
    const phases = [Phase.Lobby, Phase.Won, Phase.Lost];
    expect(phases.map((phase) => moodOf(see({ phase }), false))).toEqual(['rest', 'arrive', 'die']);
  });

  it('en el paso espera, y no parece hambrienta por no andar', () => {
    const at = (leg: Leg, food: number, hurries = false): string => moodOf(see({ leg, food }), hurries);
    expect([90, 50, 20, 19, 0].map((food) => at(Leg.Pass, food))).toEqual(['wait', 'wait', 'wait', 'hungry', 'stop']);
    expect([90, 19, 0].map((food) => at(Leg.LastNight, food))).toEqual(['brace', 'hungry', 'stop']);
    expect(at(Leg.Pass, 50, true)).toBe('wait');
  });

  it('no se la ve con prisa hasta que traga', () => {
    const hurry = new Swallowed();
    expect(hurry.seen(false, 100)).toBe(false);
    expect([120, 120 + SWALLOWS - 1, 120 + SWALLOWS].map((tick) => hurry.seen(true, tick))).toEqual([
      false,
      false,
      true,
    ]);
    // One more while it runs does not stop it, and the next one, once it walks again, takes as long.
    expect(hurry.seen(true, 150)).toBe(true);
    expect(hurry.seen(false, 200)).toBe(false);
    expect(hurry.seen(true, 201)).toBe(false);
  });

  it('frena al llegar, sin dar un salto ni volver atrás, y sigue cuando ya se ha ganado', () => {
    const at = (progress: number): number => {
      const s = { ...see({}), progress };
      return stepsAt({ a: s, b: s, t: 1 });
    };
    const steps = Array.from({ length: 400 }, (_, i) => at(0.96 + (i / 399) * 0.04));
    const paces = steps.slice(1).map((step, i) => step - steps[i]);
    // Never faster than the one before.
    paces.slice(1).forEach((pace, i) => expect(pace).toBeLessThanOrEqual(paces[i] + 1e-9));
    expect(Math.min(...paces)).toBeGreaterThan(0);
    expect(paces.at(-1)).toBeLessThan(paces[0] / 50);
    expect(at(1)).toBeCloseTo(ARRIVED);

    const onward = new Onward();
    const won = see({ phase: Phase.Won });
    expect(onward.pass(won, ONWARD.from)).toBe(0);
    expect(onward.walks).toBe(false);
    const [first, second] = [onward.pass(won, 0.5), onward.pass(won, 0.5)];
    expect(first).toBeGreaterThan(0);
    expect(second - first).toBeGreaterThan(first);
    expect(onward.walks).toBe(true);
    // Another game.
    expect(onward.pass(see({}), 0.1)).toBe(0);
    expect(onward.walks).toBe(false);
  });

  it('da pasos con lo que anda, y no con el tiempo que pasa', () => {
    const [start, half] = [see({ progress: 0 }), { ...see({}), progress: 0.5 }];
    expect(stepsAt({ a: start, b: half, t: 0 })).toBeCloseTo(start.progress * 100);
    const stride = Math.PI / 1.7;
    expect(stepsAt({ a: start, b: half, t: 1 })).toBeCloseTo((BEAST.journey * 0.5) / stride);
    expect(stepsAt({ a: half, b: half, t: 0.3 })).toBe(stepsAt({ a: half, b: half, t: 1 }));
  });
});
