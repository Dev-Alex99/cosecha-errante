import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CROPS,
  Crop,
  Deed,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  NO_OWNER,
  PICKUP,
  PROTOCOL_VERSION,
  Shot,
  Stage,
  Upgrade,
  decodeSnapshot,
  encodeCommand,
  encodeSnapshot,
  parseCommand,
  withAck,
  type ClientMessage,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

describe('órdenes de texto', () => {
  it('acepta cada orden y descarta los campos que no conoce', () => {
    const parse = (m: ClientMessage): unknown => parseCommand(encodeCommand(Object.assign({ extra: { a: 1 } }, m)));
    const commands: ClientMessage[] = [
      { t: 'create', name: 'Ana' },
      { t: 'join', name: '', code: 'ABCD' },
      { t: 'resume', code: 'ABCD', token: 'f00d' },
      { t: 'start' },
      { t: 'restart' },
      { t: 'difficulty', difficulty: Difficulty.Hard },
      { t: 'upgrade', upgrade: Upgrade.Trial },
      { t: 'leave' },
    ];
    for (const command of commands) expect(parse(command)).toEqual(command);
  });

  it.each(['create', 'join', 'resume'])(
    'sin la versión actual, %s pide recargar aunque el resto no se entienda',
    (t) => {
      const full = { t, name: 'Ana', code: 'ABCD', token: 'f00d' };
      for (const v of [undefined, null, 1, 2, '', `${PROTOCOL_VERSION}0`, [PROTOCOL_VERSION], {}]) {
        expect(parseCommand(JSON.stringify({ ...full, v }))).toBe('outdated');
        expect(parseCommand(JSON.stringify({ t, v }))).toBe('outdated');
      }
    },
  );

  it.each([
    '',
    '{',
    'null',
    '42',
    '"start"',
    '[]',
    '["start"]',
    '{}',
    '{"t":"nope"}',
    '{"t":"toString"}',
    '{"t":"upgrade"}',
    '{"t":"upgrade","upgrade":254}',
    '{"t":"upgrade","upgrade":"255"}',
    '{"t":"upgrade","upgrade":[255]}',
    '{"t":"upgrade","upgrade":"toString"}',
    '{"t":"upgrade","upgrade":{"toString":null}}',
    '{"t":["start"]}',
    '{"__proto__":{"t":"start"}}',
    '[[[',
  ])('rechaza %s', (text) => {
    expect(parseCommand(text)).toBeNull();
  });

  it.each<object>([
    { t: 'create' },
    { t: 'create', name: 7 },
    { t: 'join', name: 'x' },
    { t: 'join', name: 'x', code: ['ABCD'] },
    { t: 'join', code: { toString: null, valueOf: null } },
    { t: 'join', name: 'x', code: { toString: null, valueOf: null } },
    { t: 'resume', code: 'ABCD' },
    { t: 'resume', code: { toString: null }, token: 'x' },
    { t: 'resume', code: 'ABCD', token: null },
  ])('con la versión actual rechaza %j', (command) => {
    expect(parseCommand(JSON.stringify({ v: PROTOCOL_VERSION, ...command }))).toBeNull();
  });
});

describe('snapshot', () => {
  /** The highest id that fits, and how many there are. A crop has 15. */
  const LAST = 31,
    MANY = 300;
  /** As far from the centre as something can be, on each side. */
  const FAR = [
    { x: -512, y: 511.9375 },
    { x: 511.9375, y: -512 },
  ];
  const states = Object.fromEntries(Array.from({ length: LAST + 1 }, (_, i) => [`state ${i}`, {}]));
  beforeAll(() => void Object.assign(ENEMIES, { [LAST]: { ...ENEMIES[EnemyKind.Tick], states } }));
  afterAll(() => void Reflect.deleteProperty(ENEMIES, LAST));

  it('todos los ids que hay caben', () => {
    for (const ids of [EnemyKind, Shot, Ev]) expect(Math.max(...Object.values(ids))).toBeLessThanOrEqual(LAST);
    for (const ids of [Crop, Deed]) expect(Math.max(...Object.values(ids))).toBeLessThanOrEqual(15);
    expect(Math.max(...Object.values(Stage))).toBeLessThanOrEqual(7);
  });

  it.each(FAR)('con todo al máximo llega sin mezclar campos, y de cada lista lo que cabe: %j', (at) => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    // The ids of a game go up to 65535, and start again. These are as far from each other as they can be.
    const idOf = (i: number): number => (i % 2 ? 65_535 - i : i + 1);
    const many = <T extends object>(one: T): T[] => Array.from({ length: MANY }, (_, i) => ({ ...one, id: idOf(i) }));
    const doing = { state: `state ${LAST}`, age: 255 };
    const enemy = { ...w.enemies[0], kind: LAST, ...doing, age: 70_000, hurt: 0, burn: 1 };
    Object.assign(w, {
      tick: 2 ** 32 - 1,
      clock: 1e9,
      day: 1000,
      beastHp: 60_000,
      distance: 1e9,
      stock: Array.from({ length: 15 }, (_, crop) => 70_000 - crop),
      plots: w.plots.map(() => ({ stage: Stage.Dry, crop: 15, t: 0 })),
      enemies: many({ ...enemy, ...at }),
      projectiles: many({ id: 0, kind: LAST, owner: NO_OWNER, ...at, vx: 0, vy: 0, life: 900, damage: 1 }),
      pickups: many({ id: 0, crop: 15, ...at, life: PICKUP.life }),
      events: many({ type: LAST, ...at, a: 255, target: 0 }),
    });
    w.events[254] = { type: Ev.Hit, ...at, a: 255, target: LAST };
    for (const p of w.players.values()) {
      const mover = { x: -295, y: 167, dashT: 255, dashCd: 255, dashX: -127, dashY: 127, fireCd: 255, useCd: 255 };
      Object.assign(p, { hp: 255, crop: 255, revive: 1e9, invuln: 0, deed: 15, deedCrop: 15, deedAt: w.tick - 254 });
      Object.assign(p.mover, mover);
    }

    const bytes = encodeSnapshot(w);
    const s = decodeSnapshot(withAck(bytes, 2 ** 32 - 1));
    expect(s).toMatchObject({ tick: 2 ** 32 - 1, ack: 2 ** 32 - 1, clock: 1, day: 255, beastHp: 60_000, progress: 1 });
    expect(s.stock).toEqual(Array.from({ length: 15 }, () => 65_535));
    expect(s.players).toHaveLength(4);
    const mover = { x: -295, y: 167, dashT: 255, dashCd: 255, dashX: -127, dashY: 127, fireCd: 255, useCd: 255 };
    expect(s.players[3]).toMatchObject({ id: 3, hp: 255, crop: 255, revive: 1, ...mover });
    expect(s.players[3]).toMatchObject({ deed: 15, deedCrop: 15, deedAge: 254 });
    expect(s.plots).toEqual(w.plots.map(() => ({ stage: Stage.Dry, crop: 15, progress: 0 })));
    const ids = Array.from({ length: 255 }, (_, i) => idOf(i));
    for (const list of [s.enemies, s.shots, s.pickups]) expect([...list.keys()]).toEqual(ids);
    const flags = { ...doing, hurt: false, burning: true };
    expect(s.enemies.get(255)).toEqual({ id: 255, kind: LAST, ...flags, ...at, hp: expect.any(Number) });
    expect(s.shots.get(255)).toEqual({ id: 255, kind: LAST, owner: NO_OWNER, ...at, life: 255 });
    expect(s.pickups.get(255)).toEqual({ id: 255, crop: 15, ...at, life: 1 });
    expect(s.events).toHaveLength(255);
    expect(s.events[0]).toEqual({ type: LAST, ...at, a: 255, target: 0 });
    expect(s.events[254]).toEqual({ type: Ev.Hit, ...at, a: 255, target: LAST });
  });

  it('lo que se pasa de un campo se queda en su borde y no toca a los demás', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const [shot] = [{ id: 9, kind: 99, owner: 2, x: 9999, y: -9999, vx: 0, vy: 0, life: -3, damage: 1 }];
    Object.assign(w, { projectiles: [shot, { ...shot, id: 10, kind: 1, x: 1, y: 2, life: 4 }] });
    const { shots } = decodeSnapshot(encodeSnapshot(w));
    expect([...shots.values()]).toEqual([
      { id: 9, kind: 31, owner: 2, x: 511.9375, y: -512, life: 0 },
      { id: 10, kind: 1, owner: 2, x: 1, y: 2, life: 4 },
    ]);
  });

  it('los ids vuelven a empezar tras el 65535, y siguen siendo los mismos', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const ids = [300, 554, 809, 65_534, 65_535, 1, 2, 65_000];
    w.pickups = ids.map((id) => ({ id, crop: 1, x: 10, y: 20, life: 30 }));
    expect([...decodeSnapshot(encodeSnapshot(w)).pickups.keys()]).toEqual(ids);
  });

  it('el almacén de cada escenario llega entero, también el que no se acaba', () => {
    const stocks = Object.values(SCENARIOS).map((scenario) => {
      const w = buildWorld(scenario);
      expect(decodeSnapshot(encodeSnapshot(w)).stock).toEqual(w.stock);
      return w.stock[0];
    });
    expect(Math.max(...stocks)).toBeGreaterThan(255);
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    for (const units of [0, 10, 254, 255, 256]) {
      w.stock = [units, 1, 2];
      expect(decodeSnapshot(encodeSnapshot(w)).stock).toEqual([units, 1, 2]);
    }
  });

  it('lo que lleva cada parcela se cuenta sobre lo que dura su etapa', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const all = CROPS.flatMap(({ grow, ripe, restless }, crop) => [
      { stage: Stage.Growing, crop, t: grow / 2 },
      { stage: Stage.Ripe, crop, t: ripe / 3 },
      { stage: Stage.Restless, crop, t: restless / 4 },
    ]);
    Object.assign(w, { plots: w.plots.map((plot, i) => all[i] ?? plot) });
    const { plots } = decodeSnapshot(encodeSnapshot(w));
    for (const [i, { stage, crop }] of all.entries()) {
      expect(plots[i]).toMatchObject({ stage, crop });
      expect(plots[i].progress).toBeCloseTo(1 / (stage === Stage.Growing ? 2 : stage === Stage.Ripe ? 3 : 4), 2);
    }
  });

  it('no lleva ni un byte de más: cada disparo son 52 bits', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const size = (shots: number): number => {
      const one = { kind: Shot.Spit, owner: NO_OWNER, x: 1, y: 2, vx: 0, vy: 0, life: 3, damage: 1 };
      Object.assign(w, { enemies: [], pickups: [], events: [] });
      w.projectiles = Array.from({ length: shots }, (_, i) => ({ ...one, id: i + 1 }));
      return encodeSnapshot(w).byteLength;
    };
    // Without any, half a byte is left over.
    expect([1, 2, 3].map((shots) => size(shots) - size(0))).toEqual([6, 13, 19]);
  });

  it('uno que falla a medias no estropea el siguiente', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const good = encodeSnapshot(w).slice();
    const { enemies } = w;
    w.enemies = [{ ...enemies[0], kind: 29 as EnemyKind }];
    expect(() => encodeSnapshot(w)).toThrow(TypeError);
    w.enemies = enemies;
    expect(encodeSnapshot(w)).toEqual(good);
  });

  it('uno cortado no se lee a medias', () => {
    const bytes = encodeSnapshot(buildWorld(SCENARIOS['cuatro-jugadores']));
    expect(() => decodeSnapshot(bytes.slice(0, -2))).toThrow(RangeError);
  });
});
