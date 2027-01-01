import { expect, it, vi } from 'vitest';
import {
  ENEMIES,
  EnemyKind,
  Ev,
  SLOW_FIRE,
  Shot,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type EnemyView,
  type ShotKind,
  type Snapshot,
} from '@ce/shared';
import { changesBetween } from '../src/changes.ts';
import { aimByte, aimOf } from '../src/entities/aim.ts';
import { LEAPS } from '../src/entities/ember.ts';
import type { Show } from '../src/entities/card.ts';
import { SHOT_CARDS } from '../src/entities/index.ts';
import * as crafts from '../src/parts/crafts.ts';
import type { Fx } from '../src/render/fx.ts';
import { View } from '../src/render/view.ts';
import './all-cards.ts';

const { slowFire } = crafts;
const { Tick } = EnemyKind;
const burns = { burning: true, embers: true };
const withThem = (...list: Partial<EnemyView>[]): Snapshot =>
  ({ enemies: new Map(list.map((e, id) => [id, { id, kind: Tick, burning: false, embers: false, ...e }])) }) as never;

it('el fuego lento salta del que ardía más cerca al que prende, y solo una vez', () => {
  const near = ENEMIES[Tick].radius * 2 + SLOW_FIRE.reach;
  const places = [
    { x: 0, y: 0 },
    { x: near, y: 0 },
    { x: near + 12, y: 0 },
  ] as const;
  const before = withThem({ ...places[0], ...burns }, places[1], { ...places[2], ...burns }),
    after = withThem({ ...places[0], ...burns }, { ...places[1], ...burns }, { ...places[2], ...burns });
  const [leap, ...rest] = slowFire.catches(before, after);
  expect(rest).toEqual([]);
  expect([leap.act, leap.x, leap.y]).toEqual([LEAPS, near + 6, 0]);
  expect(Math.cos(aimOf(leap.a))).toBeCloseTo(-1, 2);
  expect(slowFire.catches(after, after)).toEqual([]);
});

it('no salta a quien prende la llamarada, ni a quien acaba de llegar, ni de quien arde como siempre', () => {
  const lit = { x: 0, y: 0, ...burns },
    alone = { x: 90, y: 0 },
    next = { x: 16, y: 0 };
  expect(slowFire.catches(withThem(lit, alone), withThem(lit, { ...alone, ...burns }))).toEqual([]);
  expect(slowFire.catches(withThem(lit), withThem(lit, { ...next, ...burns }))).toEqual([]);
  const usual = { ...lit, embers: false };
  expect(slowFire.catches(withThem(usual, next), withThem(usual, { ...next, ...burns }))).toEqual([]);
  expect(slowFire.catches(withThem(lit, next), withThem(lit, { ...next, burning: true }))).toEqual([]);
});

it('la luz del fuego lento late, y mengua hasta que se apaga sin llegar a perderse', () => {
  const lasting = Array.from({ length: 60 }, (_, i) => slowFire.sizeOf(i / 20, null));
  expect(Math.min(...lasting)).toBeGreaterThan(0.9);
  expect(Math.max(...lasting) - Math.min(...lasting)).toBeGreaterThan(0.1);
  const going = [0, 0.5, 1, 1.5, 2].map((since) => slowFire.sizeOf(0, since));
  expect(going).toEqual(going.toSorted((a, b) => b - a));
  expect(going[0]).toBeLessThan(1);
  expect(going.at(-1)).toBeGreaterThan(0.3);
});

it('la piedra de roble deja su golpe en la cara de a quien da, y una de siempre no', () => {
  const blow = (kind: ShotKind, hit: boolean): unknown[] => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.step();
    const e = w.spawnEnemy(Tick, 60, 0)!;
    w.events = [];
    const shot = {
      id: 900,
      kind,
      owner: 0,
      x: 40,
      y: 0,
      vx: 300,
      vy: 0,
      life: 30,
      damage: 0,
      hits: 1,
      struck: 0,
      radius: 0,
      leaves: 0,
    };
    w.projectiles = [shot];
    const a = decodeSnapshot(encodeSnapshot(w));
    w.tick += 2;
    w.projectiles = [];
    if (hit) w.events = [{ type: Ev.Hit, x: e.x, y: e.y, a: 7, target: e.kind }];
    return changesBetween(a, decodeSnapshot(encodeSnapshot(w))).flatMap(({ act, x, y, a: aim }) =>
      act === SHOT_CARDS[Shot.OakStone].lands ? [[x, y, aim]] : [],
    );
  };
  expect(blow(Shot.OakStone, true)).toEqual([[60 - ENEMIES[Tick].radius, 0, aimByte(0)]]);
  expect(blow(Shot.OakStone, false)).toEqual([]);
  expect(blow(Shot.Pebble, true)).toEqual([]);
});

it('salta a cada uno desde el suyo: ni de sí mismo ni del que está más lejos, en cualquier orden', () => {
  const near = ENEMIES[Tick].radius * 2 + SLOW_FIRE.reach;
  // The far one comes last: the closest is not the last one that is near enough.
  const before = withThem({ x: near, y: 0 }, { x: near + 10, y: 0, ...burns }, { x: 0, y: 0, ...burns }),
    after = withThem({ x: near, y: 0, ...burns }, { x: near + 10, y: 0, ...burns }, { x: 0, y: 0, ...burns });
  expect(slowFire.catches(before, after).map(({ x }) => x)).toEqual([near + 5]);
});

/** What a card throws, by its clip. */
const thrown = (
  show: Show | null,
): { clip: string; x: number; y: number; vx: number; vy: number; g: number; life: number }[] => {
  const all: ReturnType<typeof thrown> = [];
  const fx = {
    add: (clip: string, x: number, y: number, how: { vx: number; vy: number; g: number; life: number }) =>
      void all.push({ clip, x, y, ...how }),
    puff() {},
    sudden() {},
  };
  show?.(fx as unknown as Fx, 100, 50, aimByte(0));
  return all;
};

it('las lenguas del salto van del uno al otro por encima de sus cabezas, y caen a su altura', () => {
  const tongues = thrown(LEAPS.show);
  expect(tongues.length).toBeGreaterThan(1);
  for (const { x, y, vx, vy, g, life } of tongues) {
    expect(x).toBeLessThan(100);
    expect(x + vx * life).toBeGreaterThan(100);
    const highest = y - vy ** 2 / (2 * g);
    expect(y - highest).toBeGreaterThan(15);
    expect(Math.abs(vy * life + (g * life ** 2) / 2)).toBeLessThan(12);
  }
  expect(LEAPS).toMatchObject({ clip: null, sound: 'catch' });
});

it('las esquirlas de la piedra de roble saltan hacia quien la tiró, cada una por su lado', () => {
  const { lands, spent, clip, tail, sound } = SHOT_CARDS[Shot.OakStone],
    chips = thrown(lands!.show);
  expect(chips).toHaveLength(5);
  expect(chips.every(({ vx }) => vx < 0)).toBe(true);
  expect(new Set(chips.map(({ vy }) => Math.round(vy))).size).toBe(5);
  expect(chips.some(({ vy }) => vy < -60) && chips.some(({ vy }) => vy > 0)).toBe(true);
  expect(new Set(chips.map((one) => one.clip))).toEqual(new Set(['oak.chip', 'oak.bit']));
  expect(lands).toMatchObject({ clip: 'oak.lands', sound: 'stoneHit' });
  // Nothing of it is that of the usual one, but how it is heard to leave.
  const usual = SHOT_CARDS[Shot.Pebble];
  expect([clip.clip, spent.clip, sound]).toEqual(['oak.stone', 'oak.spent', usual.sound]);
  expect([tail?.clips.length, usual.tail]).toEqual([2, null]);
});

it('de quien arde a fuego lento sale poco humo, hacia arriba y a los dos lados', () => {
  const random = vi.spyOn(Math, 'random');
  const at = (chance: number, aside: number): ReturnType<typeof thrown> => {
    random.mockReset().mockReturnValueOnce(chance).mockReturnValueOnce(aside);
    return thrown(slowFire.show);
  };
  try {
    expect(at(0.9, 0.5)).toEqual([]);
    const [[left], [right]] = [at(0.1, 0.1), at(0.1, 0.9)];
    expect([left.clip === right.clip, left.x < 100 && left.vx < 0, right.x > 100 && right.vx > 0]).toEqual([
      false,
      true,
      true,
    ]);
    expect(left.vy).toBeLessThan(0);
    expect(left).toMatchObject({ alpha: 0.65, life: 0.8 });
  } finally {
    random.mockRestore();
  }
});

it('un golpe de otro no hace que una piedra que sigue volando dé en alguien', () => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.step();
  const e = w.spawnEnemy(Tick, 60, 0)!,
    shot = {
      id: 900,
      kind: Shot.OakStone,
      owner: 0,
      x: 40,
      y: 0,
      vx: 300,
      vy: 0,
      life: 30,
      damage: 0,
      hits: 1,
      struck: 0,
      radius: 0,
      leaves: 0,
    };
  const landings = (events: World['events'], stays: boolean): number => {
    Object.assign(w, { events: [], projectiles: [shot] });
    const a = decodeSnapshot(encodeSnapshot(w));
    w.tick += 1;
    Object.assign(w, { events, projectiles: stays ? [shot] : [] });
    const { lands } = SHOT_CARDS[Shot.OakStone];
    return changesBetween(a, decodeSnapshot(encodeSnapshot(w))).filter(({ act }) => act === lands).length;
  };
  const hit = { type: Ev.Hit, x: e.x, y: e.y, a: 7, target: e.kind };
  expect([landings([hit], false), landings([hit], true)]).toEqual([1, 0]);
  // Somebody plants next to where it was: that is not a blow.
  expect(landings([{ ...hit, type: Ev.Plant, target: 0 }], false)).toBe(0);
});

it('lo del taller no se usa hasta que están su código y sus dibujos: hasta entonces se ve lo de siempre, y no nada', () => {
  const addCrafts = vi.fn<() => void>(),
    sources = new Map<string, unknown>();
  const view = Object.create(View.prototype) as View;
  Object.assign(view, { sources, cast: { addCrafts }, beast: { savour: null } });
  view.addCrafts(crafts);
  expect(addCrafts).not.toHaveBeenCalled();
  expect(view.beast.savour).toBeNull();
  sources.set('crafts', {});
  view.addCrafts(crafts);
  expect(addCrafts).toHaveBeenCalledOnce();
  expect(view.beast.savour).toBeInstanceOf(crafts.Savour);
});
