import { expect, it, vi } from 'vitest';
import {
  Biome,
  Boon,
  Crop,
  EMBER,
  EnemyKind,
  Ev,
  Feat,
  Guest,
  Phase,
  Shot,
  Upgrade,
  World,
  computeShell,
  runState,
} from '@ce/shared';
import { aimOf } from '../src/entities/aim.ts';
import { emberSlam } from '../src/entities/enemies/ember-colossus.ts';
import { hungerSlam } from '../src/entities/enemies/white-hunger.ts';
import { cardOf } from '../src/entities/events.ts';
import { SHOT_CARDS } from '../src/entities/index.ts';
import { JUST_IN_TIME, SAVED, WAKING } from '../src/entities/waking.ts';
import * as crafts from '../src/parts/crafts.ts';
import { Cast, type Stage } from '../src/render/cast.ts';
import type { Fx } from '../src/render/fx.ts';
import type { Brambles } from '../src/render/brambles.ts';
import type { Gear } from '../src/render/gear.ts';
import { Honours } from '../src/render/honours.ts';
import type { Works } from '../src/render/works.ts';
import { table } from './table.ts';
import './all-cards.ts';

/** The real cast, without a browser: it only says which clips it plays, and where. */
function screen({ calm = false } = {}) {
  const played: { clip: unknown; x: number; y: number }[] = [];
  /** Where there was a flash. */
  const lit: number[][] = [];
  /** What the beast did. */
  const beast: string[] = [];
  const stage = {
    scene: {
      assets: { clip: (name: string) => name },
      fx: { jolt() {}, sudden() {}, add() {}, puff() {}, flash: (x: number, y: number) => void lit.push([x, y]) },
      calm,
    },
    beast: { react: (how: string) => void beast.push(how) },
    window: { left: -320, top: -180, width: 640, height: 360 },
  } as unknown as Stage;
  const cast = Object.create(Cast.prototype) as Cast;
  /** What lies on the floor. */
  const lying: unknown[] = [];
  Object.assign(cast, {
    stage,
    oneShots: {
      add: (clip: unknown, x: number, y: number, { lift = 0 } = {}) => void played.push({ clip, x, y: y - lift }),
    },
    players: {},
    enemies: {},
    worn: [],
    lying: { add: (...what: unknown[]) => void lying.push(what.slice(0, 3)) },
  });
  return { cast, played, lying, lit, fx: stage.scene.fx, beast };
}

it('la bestia nota la especia de lo que le dan, y nada con lo que va sin ella', () => {
  const { cast } = screen(),
    tasted: number[] = [];
  const { beast } = (cast as unknown as { stage: { beast: object } }).stage;
  Object.assign(beast, { savour: { taste: (crop: number) => void tasted.push(crop) } });
  for (const type of [Ev.Feed, Ev.Spice])
    cast.show(cardOf({ type, x: 0, y: 0, a: Crop.Chili, target: 0 }), 0, 0, Crop.Chili);
  expect(tasted).toEqual([Crop.Chili]);
});

it('lo que cruza el suelo al despertar o al salvarla no lo ve quien pide menos movimiento', () => {
  const wakes = cardOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn, target: 0 });
  const clips = (calm: boolean): unknown[] => {
    const { cast, played } = screen({ calm });
    for (const act of [wakes, SAVED, JUST_IN_TIME]) cast.show(act, 0, 0, Crop.Corn);
    return played.map(({ clip }) => clip);
  };
  const all = clips(false);
  expect(all).toHaveLength(6);
  expect(clips(true)).toEqual([wakes, SAVED, JUST_IN_TIME].map(({ clip }) => clip));
  expect(all).toEqual(expect.arrayContaining(clips(true)));
});

it.each([
  ['el Rescoldo', emberSlam, EMBER.slam],
  ['el Hambre Blanca', hungerSlam, 2],
] as const)('la grieta que abre %s queda en el suelo, por debajo de quien está encima', (_, slam, a) => {
  const { cast, played, lying } = screen();
  cast.show(slam, 5, 7, a);
  expect(lying).toEqual([[slam.clip, 5, 7]]);
  expect(played).toEqual([]);
});

it('lo que lee quien la salva va por encima de quien esté más arriba, él o la planta', () => {
  const { cast, played } = screen();
  cast.cheer({ x: 10, y: 50 }, 70);
  cast.cheer({ x: 10, y: 50 }, 30);
  expect(played).toEqual([
    { clip: WAKING.cheer, x: 10, y: 3 },
    { clip: WAKING.cheer, x: 10, y: -17 },
  ]);
});

it('lo construido en el caparazón está cuando llega su parte del código, sin volver a levantarse', () => {
  const { cast } = screen();
  const built: unknown[] = [];
  const works = { build: (shell: unknown, now: boolean) => void built.push([shell, now]) } as unknown as Works;
  const run = { ...runState(new World(1), 0), boons: [Boon.Well] },
    shell = computeShell([Boon.Well]);
  // It was chosen in front of everybody, but the code was not there yet.
  cast.raise(run, true);
  cast.addWorks(works);
  expect(built).toEqual([[shell, false]]);
  cast.raise(run, true);
  expect(built[1]).toEqual([shell, true]);
});

it('lo que hace el taller se ve en quien ya lo tenía cuando llega su parte del código, y luego en quien lo tome', () => {
  const { cast } = screen();
  const worn: unknown[] = [];
  const gear = { wear: (players: unknown) => void worn.push(players) } as unknown as Gear;
  const run = runState(new World(1), 0),
    players = [
      { id: 0, upgrades: [Upgrade.SlowFire], road: null, guest: Guest.Usual, hat: null },
    ] as unknown as typeof run.players;
  cast.raise({ ...run, players }, true);
  const usual = SHOT_CARDS[Shot.OakStone];
  Object.assign(SHOT_CARDS, { [Shot.OakStone]: SHOT_CARDS[Shot.Pebble] });
  const brambles = {} as Brambles;
  Object.assign(cast, { farm: {} });
  cast.addGear(gear);
  cast.addCrafts(brambles, crafts);
  expect([cast['farm'].brambles, cast['enemies'].brambles]).toEqual([brambles, brambles]);
  expect(worn).toEqual([players]);
  // Its stones and its fire are no longer the usual ones.
  expect(SHOT_CARDS[Shot.OakStone]).toBe(usual);
  expect(cast['enemies'].slowFire).toBe(crafts.slowFire);
  cast.raise(run, true);
  expect(worn).toEqual([players, []]);
});

it('los sombreros que cayeron antes de que llegue lo que los dibuja se ven puestos en cuanto llega', () => {
  const { cast } = screen();
  const done: unknown[] = [];
  const gear = {
    wear: () => void done.push('wear'),
    crown: (...who: unknown[]) => void done.push(who),
  } as unknown as Gear;
  cast.addHonours({ Honours }, () => true);
  Object.assign(cast.honours!, { hats: [Feat.Queen], landed: 2 });
  cast.honours!.crown();
  expect(done).toEqual([]);
  cast.addGear(gear);
  expect(done).toEqual(['wear', [[Feat.Queen], 2]]);
});

it('los faroles que apaga el Hambre Blanca lo están también cuando llega el código de quien vive en ellos', () => {
  const { cast } = screen();
  const lanterns = { dimmed: [] as readonly number[] };
  Object.assign((cast as unknown as { stage: Stage }).stage, { lanterns });
  const works = { build() {}, dimmed: [] } as unknown as Works;
  cast.dim([2]);
  cast.addWorks(works);
  expect([lanterns.dimmed, works.dimmed]).toEqual([[2], [2]]);
  cast.dim([]);
  expect([lanterns.dimmed, works.dimmed]).toEqual([[], []]);
});

it('la Reina cae mirando a la luz, que viene de delante, y los demás, como estaban', () => {
  const { cast } = screen();
  const fallen: unknown[] = [],
    looked: unknown[] = [];
  Object.assign(cast, {
    enemies: {
      last: () => ({ feet: { x: 3, y: 9 }, lift: 0, flip: -1 }),
      bosses: { falls: (_: EnemyKind, ...at: number[]) => void looked.push(at) },
    },
    oneShots: { add: (clip: unknown, x: number, y: number, { flip = 0 }) => void fallen.push([clip, x, y, flip]) },
  });
  for (const kind of [EnemyKind.Tick, EnemyKind.NestQueen]) cast.showDeath(kind, 0, 0);
  expect(fallen).toEqual([
    ['tick.die', 3, 9, -1],
    ['queen-turns.flee', 3, 9, 1],
  ]);
  // The camera goes to where she fell.
  expect(looked).toEqual([[3, 9]]);
});

it('al empezar otra partida se quita todo lo que se reproducía una vez, antes de lo primero que pasa en ella', () => {
  vi.stubGlobal('document', { hidden: false });
  const { host, game, view, deliver } = table();
  const did: string[] = [];
  view.undo = (guess?: number) => void did.push(`undo ${guess}`);
  view.show = () => void did.push('show');
  game.welcome(0, 2);
  deliver(20);
  did.length = 0;
  // Another stage goes on from this one.
  Object.assign(host.world, { biome: Biome.Volcano, route: Biome.Volcano, day: 2 });
  deliver(20);
  expect(did).not.toContain('undo undefined');
  host.world.phase = Phase.Lost;
  deliver(20);
  expect(did).not.toContain('undo undefined');
  did.length = 0;
  host.command(0, { t: 'restart' });
  host.world.events.push({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 });
  deliver(20);
  expect(did.filter((what) => what === 'undo undefined')).toHaveLength(1);
  expect(did.indexOf('undo undefined')).toBeLessThan(did.indexOf('show'));
});

it('lo que se quita, se quita de los dibujos y de las chispas', () => {
  const { cast, fx } = screen();
  const undone: unknown[] = [];
  const undo = (guess?: number): void => void undone.push(guess);
  Object.assign(fx, { undo });
  Object.assign(cast, { oneShots: { undo }, lying: { undo } });
  cast.undo(7);
  cast.undo();
  expect(undone).toEqual([7, 7, 7, undefined, undefined, undefined]);
});

it('la muerte se dibuja a la altura a la que se le vio, con su destello donde murió', () => {
  const { cast, played, lit } = screen();
  Object.assign(cast, {
    enemies: { last: () => ({ feet: { x: 3, y: 9 }, lift: 4, flip: 1 }), bosses: null },
  });
  cast.showDeath(EnemyKind.NestQueen, 5, 7);
  expect(played).toEqual([{ clip: 'queen-turns.flee', x: 3, y: 5 }]);
  expect(lit).toEqual([[5, 7]]);
});

it('todo lo que se enseña de lo que hace el jugador se puede deshacer, también su anillo', () => {
  const { cast } = screen();
  const guesses: unknown[] = [];
  Object.assign(cast, {
    oneShots: { add: (_: unknown, _x: number, _y: number, { guess = 0 } = {}) => void guesses.push(guess) },
  });
  cast.show(SAVED, 0, 0, Crop.Corn, 8);
  expect(guesses).toEqual([8, 8]);
});

it('de cada cosa que pasa se ven sus chispas, su dibujo donde diga su ficha y lo que hace la bestia', () => {
  const { cast, played, fx, beast } = screen();
  const seen: unknown[] = [];
  const act = {
    show: (by: Fx, x: number, y: number, a: number) => void seen.push([by.guess, x, y, a]),
    clip: 'player.fall',
    sound: 'silent',
    beast: 'pain',
  } as const;
  const aim = 90;
  cast.show(act, 3, 9, aim, 7);
  // It can be taken back, as the drawings. What comes from others later, no.
  expect(seen).toEqual([[7, 3, 9, aim]]);
  expect(fx.guess).toBe(0);
  expect(beast).toEqual(['pain']);
  // From where they aim, turned to the right, and nowhere else.
  cast.show({ ...act, spots: [{ ahead: 13, turn: -aimOf(aim), up: 5, after: 0 }] }, 3, 9, aim);
  expect(played).toEqual([
    { clip: 'player.fall', x: 3, y: 9 },
    { clip: 'player.fall', x: 16, y: 4 },
  ]);
});
