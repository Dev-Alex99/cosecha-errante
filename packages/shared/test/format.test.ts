import { createHash } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  BEAST,
  Biome,
  Boon,
  Building,
  Crop,
  Deed,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  Feat,
  Guest,
  Leg,
  NIGHT_TICKS,
  PICKUP,
  PLAYER,
  PROTOCOL_VERSION,
  Phase,
  Stage,
  TEARS,
  Upgrade,
  World,
  encodeCommand,
  encodeInput,
  encodeSnapshot,
  runState,
  type ClientMessage,
  type ServerMessage,
  storeOf,
} from '../src/index.ts';

/**
 * The hash of the sample for the current FORMAT of protocol.ts. If it changes, tabs that are open would read garbage:
 * raise FORMAT and write its number and the new hash here. It is one line on purpose: when two branches raise it at the
 * same time, Git stops at it, and the second one takes the next number.
 */
const EXPECTED = '37 ae56ec63bcdc';

type ByName<T extends { t: string }> = { [K in T['t']]: Extract<T, { t: K }> };

/** One message of each kind: a new one, or a new field, does not compile until it is here. */
const FROM_CLIENT: ByName<ClientMessage> = {
  create: { t: 'create', name: 'Ana' },
  join: { t: 'join', name: 'Ana', code: 'ABCD', seat: 1, token: 'f00d' },
  resume: { t: 'resume', code: 'ABCD', token: 'f00d' },
  start: { t: 'start' },
  restart: { t: 'restart' },
  anew: { t: 'anew' },
  difficulty: { t: 'difficulty', difficulty: Difficulty.Hard },
  seeds: { t: 'seeds', seeds: [Crop.Pumpkin, Crop.Corn, Crop.Chili] },
  guest: { t: 'guest', guest: Guest.Singer },
  hat: { t: 'hat', hat: Feat.Asleep },
  upgrade: { t: 'upgrade', upgrade: Upgrade.Trial },
  boon: { t: 'boon', boon: Boon.Well },
  road: { t: 'road', road: Biome.Volcano },
  ready: { t: 'ready', ready: true },
  leave: { t: 'leave' },
};
const fromServer = (w: World): ByName<ServerMessage> => ({
  welcome: { t: 'welcome', id: 1, code: 'ABCD', token: 'f00d', snapshotEvery: 2 },
  roster: { t: 'roster', players: [{ id: 1, name: 'Ana', online: true }] },
  run: { t: 'run', run: runState(w, 1) },
  village: { t: 'village', code: 'ABCDEFGH', kept: true },
  error: { t: 'error', reason: 'full' },
});

const KIND = 30 as EnemyKind,
  BOSS = 29 as EnemyKind;
beforeAll(() => {
  // Not one of the game: its states and its life may change without changing the format.
  const { [EnemyKind.Tick]: tick } = ENEMIES,
    states = { one: {}, two: {} };
  Object.assign(ENEMIES, { [KIND]: { ...tick, states }, [BOSS]: { ...tick, states, family: 'boss' } });
});
afterAll(() => [KIND, BOSS].forEach((kind) => Reflect.deleteProperty(ENEMIES, kind)));

/** A world with something of everything and a different number in each place, so that two that swap are noticed. */
function sample(): World {
  const w = new World(1);
  const p = w.addPlayer(1);
  w.chronicle().hurt(w, 12, EnemyKind.Tick);
  Object.assign(p, { aim: 1, hp: 61, crop: 2, invuln: 5, downed: true, moving: false, absent: true, kills: 300 });
  Object.assign(p, {
    revive: PLAYER.reviveTicks / 5,
    upgrades: [Upgrade.Trial],
    offer: [Upgrade.HardGrain],
    vote: 4,
    road: 2,
    guest: Guest.Muleteer,
    hat: Feat.Hunger,
  });
  Object.assign(p, { deed: Deed.Water, deedCrop: 1, deedAt: 70_000 - 22 });
  p.guarded = true;
  Object.assign(p.mover, { run: 9, x: 10.5, y: -20.25, dashT: 3, dashCd: 4, dashX: -5, dashY: 6, fireCd: 7, useCd: 8 });
  Object.assign(p.mover, { loadT: 9, load: 1 });
  Object.assign(w, { tick: 70_000, phase: Phase.Won, night: true, clock: NIGHT_TICKS / 3, day: 9, beastHp: 260 });
  Object.assign(w, {
    food: 33,
    haste: BEAST.hasteMax / 2,
    tearful: BEAST.tearfulMax / 4,
    distance: BEAST.journey / 4,
    sap: 3,
    stock: storeOf(500, 11, 12),
  });
  w.biome = Biome.Ice;
  Object.assign(w, { boons: [Boon.DeepBarn], choice: [Boon.ExtraBed, Boon.Well], luck: true });
  w.seeds = [Crop.Pumpkin, Crop.Chili, Crop.Corn];
  w.leg = Leg.LastNight;
  w.village = {
    v: 1,
    relics: [Biome.Volcano],
    works: { [Building.Granary]: { level: 1, given: [2, 3], relic: true } },
    feats: [Feat.Queen, Feat.Late],
  };
  w.plots.forEach((plot, i) => Object.assign(plot, { stage: i % 2 ? Stage.Dry : Stage.Empty, crop: i % 3 }));
  Object.assign(w.plots[4], { stage: Stage.Growing, patience: 1.5 });
  w.plots[5].compost = true;
  w.plots[3].frozen = true;
  Object.assign(w, { iced: storeOf(21, 22, 23), dimmed: [6] });
  const enemy = {
    id: 401,
    kind: KIND,
    x: 30,
    y: 40,
    hp: 1,
    maxHp: 4,
    state: 'two',
    age: 21,
    hurt: 0,
    burn: 1,
    embers: true,
    crying: 0,
    wept: 0,
    thorns: false,
  };
  const rest = { cooldown: 0, brood: 0, kx: 0, ky: 0, dx: 0, dy: 0, alone: 0, lastHitBy: 0 };
  w.enemies = [
    { ...enemy, ...rest },
    { ...enemy, ...rest, id: 404, kind: BOSS, crying: 2, wept: TEARS.tires - 1 },
  ];
  w.projectiles = [
    {
      id: 402,
      kind: 3,
      owner: 13,
      x: 50,
      y: 60,
      vx: 0,
      vy: 0,
      life: 14,
      damage: 0,
      hits: 1,
      struck: 0,
      radius: 0,
      leaves: 0,
    },
  ];
  w.pickups = [
    { id: 403, crop: 1, x: 70, y: 80, lives: [1, 2, PICKUP.life], stays: false },
    { id: 405, crop: 2, x: 75, y: 85, lives: [3, 4], stays: true },
  ];
  w.events = [
    { type: 15, x: 90, y: 100, a: 16, target: 0 },
    { type: Ev.Hit, x: 110, y: 120, a: 17, target: 18 },
    { type: Ev.Dull, x: 130, y: 140, a: 19, target: 20 },
    { type: Ev.Spoils, x: 150, y: 160, a: 21, target: 22 },
    { type: Ev.Toss, x: 170, y: 180, a: 23, target: 24 },
  ];
  return w;
}

it('what travels has the shape that FORMAT says', () => {
  const w = sample();
  const hash = createHash('sha256');
  hash.update(encodeSnapshot(w));
  hash.update(encodeInput({ seq: 70_000, mx: -1, my: 2, ax: -300, ay: 400, buttons: 5, crop: 6 }));
  for (const message of Object.values(FROM_CLIENT)) hash.update(encodeCommand(message).replace(PROTOCOL_VERSION, ''));
  hash.update(JSON.stringify(fromServer(w)));
  const [format] = PROTOCOL_VERSION.split('-');
  expect(`${format} ${hash.digest('hex').slice(0, 12)}`).toBe(EXPECTED);
});
