import { expect, it, vi } from 'vitest';
import {
  BEAST,
  Crop,
  EnemyKind,
  Leg,
  Phase,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Snapshot,
} from '@ce/shared';
import { Facing, Fewer, SPOILS_TIP } from '../src/facing.ts';
import './all-cards.ts';

const QUEEN = 'Son menos: la Reina irá perdiendo fuerza';

/** Three in front of a boss, and what there is to say each time that some time goes by. */
function table(kind: EnemyKind | null = EnemyKind.NestQueen) {
  const w = new World(1);
  for (const id of [0, 1, 2]) w.addPlayer(id);
  w.start();
  Object.assign(w, { leg: Leg.LastNight, night: true, distance: BEAST.journey });
  if (kind !== null) w.spawnEnemy(kind, 0, 0);
  const fewer = new Fewer();
  const see = (change: Partial<Snapshot> = {}): string =>
    fewer.see({ ...decodeSnapshot(encodeSnapshot(w)), ...change });
  const after = (seconds: number): string => {
    see();
    w.tick += sec(seconds);
    return see();
  };
  see();
  return { w, fewer, see, after };
}

it('si alguien se va con un jefe delante, dice que este irá perdiendo fuerza, hasta que haya sitio para leerlo', () => {
  const { w, fewer, after } = table();
  expect(after(5)).toBe('');
  w.setAbsent(2, true);
  expect(after(1)).toBe(QUEEN);
  expect(after(5)).toBe(QUEEN);
  fewer.said();
  expect(after(5)).toBe('');
});

it('vale igual para quien deja su sitio', () => {
  const { w, after } = table();
  w.removePlayer(2);
  expect(after(1)).toBe(QUEEN);
});

it('lo dice una vez por cada uno que se va, por muchos cortes de red que tenga', () => {
  const { w, fewer, after } = table();
  w.setAbsent(2, true);
  after(1);
  fewer.said();
  for (let i = 0; i < 3; i++) {
    w.setAbsent(2, false);
    expect(after(5)).toBe('');
    w.setAbsent(2, true);
    expect(after(5)).toBe('');
  }
  w.setAbsent(1, true);
  expect(after(1)).toBe(QUEEN);
});

it('de un corte de menos de un segundo no dice nada', () => {
  const { w, after } = table();
  w.setAbsent(2, true);
  expect(after(0.9)).toBe('');
  w.setAbsent(2, false);
  expect(after(5)).toBe('');
  w.setAbsent(2, true);
  expect(after(0.9)).toBe('');
});

it('sin jefe, sin nadie que lo lea o con la partida acabada no hay nada que decir', () => {
  const none = table(null);
  none.w.setAbsent(2, true);
  expect(none.after(5)).toBe('');
  const { w, see, after } = table();
  for (const id of [0, 1, 2]) w.setAbsent(id, true);
  expect(after(5)).toBe('');
  w.setAbsent(0, false);
  expect(after(5)).toBe(QUEEN);
  expect(see({ phase: Phase.Lost })).toBe('');
});

it('con otro jefe empieza de nuevo, y de quien ya no estaba cuando llegó no dice nada', () => {
  const { w, fewer, after } = table();
  w.setAbsent(2, true);
  after(1);
  fewer.said();
  w.enemies = [];
  w.spawnEnemy(EnemyKind.EmberColossus, 0, 0);
  expect(after(5)).toBe('');
  w.setAbsent(2, false);
  after(1);
  w.setAbsent(2, true);
  expect(after(1)).toMatch(/^Son menos: .*Rescoldo irá perdiendo fuerza$/);
});

it('lo que solo sirve mientras lo hace, como cortar a la Reina cuando se rehace, no espera; lo demás, sí', () => {
  const { w } = table();
  const told = (state: string): boolean[] => {
    const now: boolean[] = [];
    w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!.state = state;
    const hud = {
      tip: (_text: string, _seconds?: number, hurries = false) => void now.push(hurries),
      advise: () => false,
    };
    new Facing().explain(hud, decodeSnapshot(encodeSnapshot(w)), w.seeds);
    return now;
  };
  expect([told('mend'), told('eat'), told('walk')]).toEqual([[true], [false], []]);
});

it('dice que lo que deja un jefe no caduca cuando hay sitio para leerlo, y una sola vez en cada navegador', () => {
  const shelf = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => shelf.get(key) ?? null,
    setItem: (key: string, text: string) => void shelf.set(key, text),
  });
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.leg = Leg.Descent;
  const heap = { id: 900, crop: Crop.Corn, x: 60, y: 0, lives: [900] };
  let facing = new Facing(),
    isFree = true;
  const said = (change: Partial<Snapshot> = {}): string[] => {
    const all: string[] = [];
    const hud = { tip: () => {}, advise: (text: string) => isFree && all.push(text) > 0 };
    facing.explain(hud, { ...decodeSnapshot(encodeSnapshot(w)), ...change }, w.seeds);
    return all;
  };
  w.pickups = [{ ...heap, stays: false }];
  expect(said()).toEqual([]);
  w.pickups = [{ ...heap, stays: true }];
  expect(said({ phase: Phase.Lost })).toEqual([]);
  // While the dawn is being told, it waits.
  isFree = false;
  said();
  isFree = true;
  expect(said()).toEqual([SPOILS_TIP]);
  expect(said()).toEqual([]);
  facing = new Facing();
  expect(said()).toEqual([]);
  // Where nothing can be kept, once in each page.
  vi.unstubAllGlobals();
  facing = new Facing();
  expect([said(), said()]).toEqual([[SPOILS_TIP], []]);
});
