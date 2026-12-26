import { describe, expect, it } from 'vitest';
import {
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  PICKUP,
  PROTOCOL_VERSION,
  Stage,
  Upgrade,
  decodeSnapshot,
  encodeCommand,
  encodeSnapshot,
  parseCommand,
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
  it('con todo al máximo llega sin mezclar campos, y de cada lista lo que cabe', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    // Ids are one byte, far beyond the content of 1.0. The store may have as many crops as ids.
    const LAST = 255,
      MANY = 300;
    const many = <T extends object>(one: T): T[] => Array.from({ length: MANY }, (_, i) => ({ ...one, id: i + 1 }));
    // The states of an enemy share a byte with two marks.
    const states = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`state ${i}`, {}]));
    Object.assign(ENEMIES, { [LAST]: { ...ENEMIES[EnemyKind.Tick], states } });
    const doing = { state: 'state 63', age: 255 };
    const enemy = { ...w.enemies[0], kind: LAST, ...doing, age: 70_000, hurt: 0, burn: 1 };
    const at = { x: -300, y: 171.5 };
    Object.assign(w, {
      stock: Array.from({ length: LAST }, (_, crop) => 70_000 - crop),
      plots: w.plots.map(() => ({ stage: Stage.Dry, crop: LAST, t: 0 })),
      enemies: many({ ...enemy, ...at }),
      projectiles: many({ id: 0, kind: LAST, owner: LAST, ...at, vx: 0, vy: 0, life: 900, damage: 1 }),
      pickups: many({ id: 0, crop: LAST, ...at, life: PICKUP.life }),
      events: many({ type: Ev.Hit, ...at, a: LAST, target: LAST }),
    });
    for (const p of w.players.values())
      Object.assign(p, { kills: 70_000, deed: 15, deedCrop: 15, deedAt: w.tick - 254 });

    const s = decodeSnapshot(encodeSnapshot(w));
    Reflect.deleteProperty(ENEMIES, LAST);
    expect(s.stock).toEqual(Array.from({ length: LAST }, () => 65_535));
    expect(s.players.map((p) => p.kills)).toEqual([65_535, 65_535, 65_535, 65_535]);
    expect(s.players[3]).toMatchObject({ deed: 15, deedCrop: 15, deedAge: 254 });
    expect(s.plots.at(-1)).toEqual({ stage: Stage.Dry, crop: LAST, progress: 0 });
    expect(s.enemies.size).toBe(255);
    const flags = { ...doing, hurt: false, burning: true };
    expect(s.enemies.get(255)).toMatchObject({ kind: LAST, ...flags, ...at });
    expect(s.shots.size).toBe(255);
    expect(s.shots.get(255)).toEqual({ id: 255, kind: LAST, owner: LAST, ...at, life: 255 });
    expect(s.pickups.size).toBe(255);
    expect(s.pickups.get(255)).toEqual({ id: 255, crop: LAST, ...at, life: 1 });
    expect(s.events).toHaveLength(255);
    expect(s.events.at(-1)).toEqual({ type: Ev.Hit, ...at, a: LAST, target: LAST });
  });
});
