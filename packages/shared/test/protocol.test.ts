import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BEAST,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  Deed,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  NIGHT_TICKS,
  NO_OWNER,
  PICKUP,
  PLAYER,
  PROTOCOL_VERSION,
  Phase,
  Shot,
  Stage,
  Upgrade,
  Weeps,
  World,
  clippedNumbers,
  decodeSnapshot,
  encodeCommand,
  encodeSnapshot,
  parseCommand,
  withAck,
  type ClientMessage,
  type Snapshot,
  storeOf,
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
      { t: 'seeds', seeds: [Crop.Pumpkin, Crop.Corn, Crop.Chili] },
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
    '{"t":"seeds","seeds":[0,1]}',
    '{"t":"seeds","seeds":[0,1,9]}',
    '{"t":"upgrade"}',
    '{"t":"upgrade","upgrade":254}',
    '{"t":"upgrade","upgrade":"255"}',
    '{"t":"upgrade","upgrade":[255]}',
    '{"t":"upgrade","upgrade":"toString"}',
    '{"t":"upgrade","upgrade":{"toString":null}}',
    '{"t":"boon"}',
    '{"t":"boon","boon":6}',
    '{"t":"boon","boon":"1"}',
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
  /** The shots fly out of the shell. */
  const twice = ({ x, y }: { x: number; y: number }) => ({
    x: 2 * x + (x > 0 ? 1 / 16 : 0),
    y: 2 * y + (y > 0 ? 1 / 16 : 0),
  });
  const states = Object.fromEntries(Array.from({ length: LAST + 1 }, (_, i) => [`state ${i}`, {}]));
  beforeAll(() => void Object.assign(ENEMIES, { [LAST]: { ...ENEMIES[EnemyKind.Tick], states } }));
  afterAll(() => void Reflect.deleteProperty(ENEMIES, LAST));

  it('todos los ids que hay caben', () => {
    for (const ids of [EnemyKind, Shot, Ev]) expect(Math.max(...Object.values(ids))).toBeLessThanOrEqual(LAST);
    for (const ids of [Crop, Deed]) expect(Math.max(...Object.values(ids))).toBeLessThanOrEqual(15);
    expect(Math.max(...Object.values(Stage))).toBeLessThanOrEqual(7);
  });

  /** The numbers that did not fit in a snapshot that was read again, which is also given. */
  function travel(w: World): { s: Snapshot; clipped: number } {
    const before = clippedNumbers();
    const bytes = encodeSnapshot(w);
    return { s: decodeSnapshot(withAck(bytes, 2 ** 32 - 1)), clipped: clippedNumbers() - before };
  }

  it.each(FAR)('con todo al máximo llega sin mezclar campos, y de cada lista lo que cabe: %j', (at) => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    // The ids of a game go up to 65535, and start again. These are as far from each other as they can be.
    const idOf = (i: number): number => (i % 2 ? 65_535 - i : i + 1);
    const many = <T extends object>(one: T): T[] => Array.from({ length: MANY }, (_, i) => ({ ...one, id: idOf(i) }));
    const doing = { state: `state ${LAST}`, age: 255 };
    const enemy = { ...w.enemies[0], kind: LAST, ...doing, age: 70_000, hurt: 0, burn: 1, embers: true };
    Object.assign(w, {
      tick: 2 ** 32 - 1,
      phase: Phase.Playing,
      night: true,
      clock: NIGHT_TICKS,
      day: 255,
      beastHp: 65_535,
      food: 255,
      haste: BEAST.hasteMax,
      // It goes on a little after it has arrived.
      distance: BEAST.journey + 1,
      stock: Array.from({ length: 15 }, (_, crop) => 65_535 - crop),
      plots: w.plots.map(() => ({
        stage: Stage.Dry,
        crop: 15,
        t: 0,
        patience: 1,
        compost: false,
        wild: false,
        frozen: false,
      })),
      enemies: many({ ...enemy, ...at }),
      projectiles: many({ id: 0, kind: LAST, owner: NO_OWNER, ...twice(at), vx: 0, vy: 0, life: 255, damage: 1 }),
      pickups: many({ id: 0, crop: 15, ...at, lives: [1, PICKUP.last - 1, PICKUP.last], stays: false }),
      events: many({ type: LAST, ...at, a: 255, target: 0 }),
    });
    w.events[254] = { type: Ev.Hit, ...at, a: 255, target: LAST };
    for (const p of w.players.values()) {
      const mover = { x: -295, y: 167, dashT: 255, dashCd: 255, dashX: -127, dashY: 127, fireCd: 255, useCd: 255 };
      Object.assign(p, {
        hp: 255,
        crop: 255,
        revive: PLAYER.reviveTicks,
        invuln: 0,
        deed: 15,
        deedCrop: 15,
        deedAt: w.tick - 254,
      });
      Object.assign(p.mover, mover);
    }

    const { s, clipped } = travel(w);
    expect(clipped).toBe(0);
    expect(s).toMatchObject({ tick: 2 ** 32 - 1, ack: 2 ** 32 - 1, phase: Phase.Playing, night: true, clock: 1 });
    expect(s).toMatchObject({ day: 255, beastHp: 65_535, food: 255, haste: BEAST.hasteMax, progress: 1 });
    expect(s.stock).toEqual(w.stock);
    expect(s.players).toHaveLength(4);
    const mover = { x: -295, y: 167, dashT: 255, dashCd: 255, dashX: -127, dashY: 127, fireCd: 255, useCd: 255 };
    expect(s.players[3]).toMatchObject({ id: 3, hp: 255, crop: 255, revive: 1, ...mover });
    expect(s.players[3]).toMatchObject({ deed: 15, deedCrop: 15, deedAge: 254 });
    expect(s.plots).toEqual(
      w.plots.map(() => ({
        stage: Stage.Dry,
        crop: 15,
        progress: 0,
        patient: false,
        compost: false,
        wild: false,
        frozen: false,
        waits: false,
      })),
    );
    const ids = Array.from({ length: 255 }, (_, i) => idOf(i));
    for (const list of [s.enemies, s.shots, s.pickups]) expect([...list.keys()]).toEqual(ids);
    const flags = { ...doing, hurt: false, burning: true, embers: true, fades: true, weeps: Weeps.No, thorns: false };
    expect(s.enemies.get(255)).toEqual({ id: 255, kind: LAST, ...flags, ...at, hp: expect.any(Number) });
    expect(s.shots.get(255)).toEqual({ id: 255, kind: LAST, owner: NO_OWNER, ...twice(at), life: 255 });
    expect(s.pickups.get(255)).toEqual({ id: 255, crop: 15, ...at, units: 3, going: 2, stays: false });
    expect(s.events).toHaveLength(255);
    expect(s.events[0]).toEqual({ type: LAST, ...at, a: 255, target: 0 });
    expect(s.events[254]).toEqual({ type: Ev.Hit, ...at, a: 255, target: LAST });
  });

  it('con valores intermedios llega lo mismo, y lo que queda un poco no se lee como nada', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    // Well fed and in a hurry, it goes at its fastest.
    Object.assign(w, { phase: Phase.Playing, night: false, clock: DAY_TICKS / 3, day: 9, beastHp: 100.2, food: 80 });
    Object.assign(w, { haste: 2, distance: BEAST.journey / 4 });
    const [p, q] = w.players.values();
    Object.assign(p, { aim: 1, hp: 50.1, crop: 2, revive: PLAYER.reviveTicks / 5, moving: true, downed: false });
    Object.assign(p.mover, { x: 10.5, y: -20.25, dashT: 3, dashCd: 4, dashX: -5, dashY: 6, fireCd: 7, useCd: 8 });
    Object.assign(q, { aim: -2, hp: 0.3 });
    const { s, clipped } = travel(w);
    expect(clipped).toBe(0);
    expect(s).toMatchObject({ phase: Phase.Playing, night: false, day: 9, beastHp: 101, food: 80 });
    expect(s.clock).toBeCloseTo(1 / 3, 2);
    expect(s.progress).toBeCloseTo(1 / 4, 4);
    expect(s.walk).toBeCloseTo(BEAST.wellFedSpeed * BEAST.hasteSpeed, 2);
    expect(s.players[0]).toMatchObject({ ...p.mover, hp: 51, crop: 2, moving: true, downed: false });
    expect(s.players[0].aim).toBeCloseTo(1, 1);
    expect(s.players[0].revive).toBeCloseTo(1 / 5, 2);
    expect(s.players[1].aim).toBeCloseTo(-2, 1);
    expect(s.players[1].hp).toBe(1);
    for (w.haste = 0; w.haste <= BEAST.hasteMax; w.haste++) {
      const more = decodeSnapshot(encodeSnapshot(w)).haste - w.haste;
      expect(more).toBeGreaterThanOrEqual(-1e-9);
      expect(more).toBeLessThan(w.haste === 0 ? 1e-9 : BEAST.hasteMax / 255);
    }
  });

  it('el disparo que más lejos llega cabe: el de una avispa a quien la cruza con una esquiva y se da la vuelta', () => {
    const w = new World(1);
    const p = w.addPlayer(0);
    w.start();
    w.enemies = [];
    w.spawnEnemy(EnemyKind.Wasp, 291, 0)!.cooldown = 0;
    Object.assign(p.mover, { x: 240, y: 0 });
    let farthest = 0;
    for (let tick = 0; tick < 100; tick++) {
      const mx = tick < 6 ? 0 : tick < 13 ? 127 : -127;
      w.applyInput(0, { seq: 1, mx, my: 0, ax: 0, ay: 0, buttons: tick === 6 ? Btn.Dash : 0, crop: Crop.Corn });
      w.step();
      const { s, clipped } = travel(w);
      expect(clipped).toBe(0);
      for (const shot of w.projectiles) {
        expect(Math.abs(s.shots.get(shot.id)!.x - shot.x)).toBeLessThanOrEqual(1 / 32);
        farthest = Math.max(farthest, shot.x);
      }
    }
    // Otherwise it proves nothing: a place that is not of a shot only gets to 512.
    expect(farthest).toBeGreaterThan(530);
  });

  it('lo que se pasa de un campo se queda en su borde, no toca a los demás y se cuenta', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const [shot] = [{ id: 9, kind: 99, owner: 2, x: 9999, y: -9999, vx: 0, vy: 0, life: -3, damage: 1 }];
    Object.assign(w, { projectiles: [shot, { ...shot, id: 10, kind: 1, x: 1, y: 2, life: 4 }] });
    const { s, clipped } = travel(w);
    expect(clipped).toBe(4);
    expect([...s.shots.values()]).toEqual([
      { id: 9, kind: 31, owner: 2, x: 1023.9375, y: -1024, life: 0 },
      { id: 10, kind: 1, owner: 2, x: 1, y: 2, life: 4 },
    ]);
  });

  it('los ids vuelven a empezar tras el 65535, y siguen siendo los mismos', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const ids = [300, 554, 809, 65_534, 65_535, 1, 2, 65_000];
    w.pickups = ids.map((id) => ({ id, crop: 1, x: 10, y: 20, lives: [30], stays: false }));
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
      w.stock = storeOf(units, 1, 2);
      expect(decodeSnapshot(encodeSnapshot(w)).stock).toEqual(storeOf(units, 1, 2));
    }
  });

  it('lo que lleva cada parcela se cuenta sobre lo que dura su etapa', () => {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const all = CROPS.flatMap(({ grow, ripe, restless }, crop) => [
      { stage: Stage.Growing, crop, t: grow / 2, patience: 1, compost: false, wild: false, frozen: false },
      { stage: Stage.Ripe, crop, t: ripe / 3, patience: 1, compost: false, wild: false, frozen: false },
      { stage: Stage.Restless, crop, t: restless / 4, patience: 1.5 },
    ]);
    Object.assign(w, { plots: w.plots.map((plot, i) => all[i] ?? plot) });
    const { plots } = decodeSnapshot(encodeSnapshot(w));
    for (const [i, { stage, crop, patience }] of all.entries()) {
      expect(plots[i]).toMatchObject({ stage, crop, patient: patience > 1 });
      expect(plots[i].progress).toBeCloseTo(1 / (stage === Stage.Growing ? 2 : stage === Stage.Ripe ? 3 : 4), 2);
    }
  });

  /** As many of each as in the largest one seen in a game, all with ids in a row. */
  const FULL = { enemies: 30, projectiles: 98, pickups: 20, hits: 8, events: 1 };
  function sizeWith(count: Partial<typeof FULL & { players: number; plots: number; watered: number }>): number {
    const w = buildWorld(SCENARIOS['cuatro-jugadores']);
    const many = <T extends object>(n = 0, one: T): (T & { id: number })[] =>
      Array.from({ length: n }, (_, i) => ({ ...one, id: i + 1 }));
    const at = { x: 1, y: 2 };
    Object.assign(w, {
      enemies: many(count.enemies, { ...w.enemies[0], ...at }),
      projectiles: many(count.projectiles, { kind: Shot.Spit, owner: 0, ...at, vx: 0, vy: 0, life: 3, damage: 1 }),
      pickups: many(count.pickups, { crop: Crop.Corn, ...at, lives: [3], stays: false }),
      events: [
        ...many(count.events, { type: Ev.Boom, ...at, a: 0, target: 0 }),
        ...many(count.hits, { type: Ev.Hit, ...at, a: 0, target: 0 }),
      ],
      plots: [...w.plots, ...many(count.plots, w.plots[0]), ...many(count.watered, w.plots[3])],
    });
    const [p] = w.players.values();
    for (let i = 0; i < (count.players ?? 0); i++) w.players.set(10 + i, { ...p, id: 10 + i });
    return encodeSnapshot(w).byteLength;
  }

  it.each([
    ['enemies', 64],
    ['projectiles', 54],
    ['pickups', 50],
    ['events', 43],
    ['hits', 48],
    ['players', 144],
    ['plots', 8],
    ['watered', 18],
  ] as const)('de %s, cada uno ocupa %i bits', (what, bits) => {
    // Eight of something take as many bytes as bits takes each one. If one grows, all the snapshots do.
    expect(sizeWith({ [what]: 8 }) - sizeWith({})).toBe(bits);
  });

  it('el más lleno que se ha visto ocupa unos 1.220 bytes, y no crece sin que se note', () => {
    expect(sizeWith(FULL)).toBeLessThanOrEqual(1225);
  });

  it('no lleva ni un byte de más', () => {
    // Six bits are left over without any shot.
    expect([1, 2, 3, 4].map((projectiles) => sizeWith({ projectiles }) - sizeWith({}))).toEqual([7, 14, 21, 27]);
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
