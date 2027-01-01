import { expect, it, vi } from 'vitest';
import {
  Guest,
  BOMB,
  Biome,
  Difficulty,
  ENEMIES,
  EnemyKind,
  Ev,
  computeStats,
  OFFERED,
  UPGRADES,
  Upgrade,
  type RunState,
  type UpgradeId,
  RUINS,
  USUAL_SEEDS,
  storeOf,
} from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { cardOf } from '../src/entities/events.ts';
import { UPGRADE_CARDS } from '../src/entities/gifts.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { UPGRADED } from '../src/entities/player.ts';
import { waitingFor } from '../src/choices.ts';
import { handsOf } from '../src/hands.ts';
import { Icons } from '../src/icons.ts';
import type { Fx } from '../src/render/fx.ts';
import { standingOf, stillAsked } from '../src/upgrades.ts';
import { table } from './table.ts';
import './all-cards.ts';

const places = vi.hoisted((): Record<string, { x?: number }> => ({}));
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, from: { x?: number } = {}) => void (places[cue] = { x: from.x }),
  silence() {},
  setScene() {},
  listenFrom() {},
  prepare() {},
}));

const { HardGrain, LongEmber, HeavyPulp, GoodHand, Patience, BigRation, LongCry, SlowFire, OakSling } = Upgrade;
const { TightCob, WickPumpkin, WildSeed, Seasoning, Barrow } = Upgrade;
const run = (sap: number, upgrades: UpgradeId[], offer: UpgradeId[]): RunState => ({
  difficulty: Difficulty.Normal,
  stretch: 0,
  since: 1,
  biome: Biome.Forest,
  lands: [],
  roads: [],
  ahead: null,
  seeds: USUAL_SEEDS,
  leader: 0,
  sap,
  boons: [],
  choice: [],
  iced: storeOf(0, 0, 0),
  dimmed: [],
  luck: false,
  resumes: false,
  village: RUINS,
  tale: null,
  players: [
    { id: 0, guest: 0, hat: null, upgrades: [HeavyPulp], offer: [], vote: null, road: null, ready: false },
    { id: 1, guest: 0, hat: null, upgrades, offer, vote: null, road: null, ready: false },
  ],
});

it('cada carta dice con los números del juego qué cambia para quien la lee', () => {
  const offered = run(2, [], [...OFFERED]);
  const [{ cards }] = handsOf(offered, 1, waitingFor(offered, 1, null, true));
  expect(cards.map(({ id, name, text }) => ['upgrade' in id && id.upgrade, name, text])).toEqual([
    [HardGrain, 'Grano duro', 'Cuatro granos atraviesan a quien dan y hieren algo al siguiente'],
    [LongEmber, 'Brasa larga', 'El chile quema 3\u00a0s y no 2'],
    [HeavyPulp, 'Pulpa pesada', 'La calabaza alcanza un 20% más lejos'],
    [GoodHand, 'Buena mano', 'Arrancar una planta inquieta te da el triple y no el doble'],
    [Patience, 'Paciencia', 'Lo que riegas aguanta inquieto 9\u00a0s y no 6'],
    [BigRation, 'Ración generosa', 'Lo que das a la bestia alimenta un 30% más'],
    [LongCry, 'Llanto largo', 'El llanto dura 7\u00a0s y no 5'],
    [SlowFire, 'Fuego lento', 'El chile quema 8\u00a0s y se contagia'],
    [OakSling, 'Honda de roble', 'Hiere 7 y no 5'],
    [TightCob, 'Mazorca prieta', 'En hilera: hasta un tercio más lejos, y cada grano hiere 13 y no 11'],
    [WickPumpkin, 'Calabaza de mecha', 'Alcanza un 40% más y hiere 80 y no 70'],
    [WildSeed, 'Semilla brava', 'Lo que riegas, inquieto, da 2 más'],
    [Seasoning, 'Sazón', 'Chile y calabaza le hacen el triple'],
    [Barrow, 'Carretilla', 'Cosechas de una vez todo lo listo del bancal'],
  ]);
  // What the workshop makes also says what it takes, and nothing else does.
  expect(cards.flatMap(({ id, loses }) => (loses && 'upgrade' in id ? [[id.upgrade, loses]] : []))).toEqual([
    [SlowFire, 'La llamarada hiere 10 y no 20'],
    [OakSling, 'Más lenta, y un cultivo cada 1,3\u00a0s'],
    [TightCob, 'Ya no se abren a los lados'],
    [WickPumpkin, 'Revienta 0,7\u00a0s después de caer'],
    [WildSeed, 'Si despierta, 50% más de vida'],
    [Seasoning, 'Y la alimentan un 15% menos'],
    [Barrow, 'Después andas un 50% más lento 2\u00a0s'],
  ]);
  // And that nobody gets a second one: no more are offered to whoever has one.
  expect(cards.flatMap(({ id, only }) => (only && 'upgrade' in id ? [[id.upgrade, only]] : []))).toEqual(
    OFFERED.filter((id) => UPGRADES[id].crafted !== undefined).map((id) => [id, '(taller: solo una)']),
  );
  for (const id of OFFERED) expect(Object.keys(UPGRADE_CARDS)).toContain(String(id));
  expect(new Set(OFFERED.map((id) => UPGRADES[id].name)).size).toBe(OFFERED.length);
});

it('ninguna carta deja una cifra al final de un renglón y su unidad en el siguiente', () => {
  const none = computeStats([]);
  for (const [id, card] of Object.entries(UPGRADE_CARDS)) {
    const all = computeStats([Number(id) as UpgradeId]);
    for (const says of [card.text(none, all), card.loses?.(none, all) ?? ''])
      expect(says).not.toMatch(/\d (s|m|%|ticks)(?!\p{L})/u);
  }
});

it('cuenta lo que espera a quien mira, y lo que ya tiene', () => {
  const offer = [LongEmber, HeavyPulp];
  expect(standingOf(run(9, [HardGrain], offer), 1, null)).toMatchObject({ sap: 9, waiting: 2, taken: [HardGrain] });
  expect(standingOf(run(9, [HardGrain], offer), 0, null)).toMatchObject({ waiting: 0, taken: [HeavyPulp], offer: [] });
  // The game has already forgotten them, or does not know them yet.
  expect(standingOf(run(9, [], offer), 3, null)).toMatchObject({ waiting: 0, taken: [], offer: [] });
  const strange = [250 as UpgradeId];
  expect(standingOf(run(2, strange, strange), 1, null)).toMatchObject({ taken: [], offer: [] });
  expect(standingOf(run(2, [Upgrade.Trial], [Upgrade.Trial]), 1, null)).toMatchObject({ taken: [], offer: [] });
});

it('lo que se acaba de pedir no se vuelve a ofrecer mientras no contesta el servidor', () => {
  const ids = (state: RunState, asked: UpgradeId): UpgradeId[] => standingOf(state, 1, asked).offer;
  const waiting = run(5, [], [HardGrain, LongEmber, HeavyPulp]);
  expect(ids(waiting, LongEmber)).toEqual([]);
  expect(standingOf(waiting, 1, LongEmber).waiting).toBe(1);
  // It answers, and there is another choice.
  expect(ids(run(5, [LongEmber], [HardGrain, HeavyPulp]), LongEmber)).toEqual([HardGrain, HeavyPulp]);
});

it('lo pedido deja de esperar cuando llega, y también si empieza otra partida sin que llegara', () => {
  const offer = [HardGrain, LongEmber];
  expect(stillAsked(run(2, [], offer), 1, LongEmber)).toBe(LongEmber);
  expect(stillAsked(run(2, [LongEmber], []), 1, LongEmber)).toBeNull();
  expect(stillAsked(run(0, [], []), 1, LongEmber)).toBeNull();
  // What waits for somebody else says nothing of this one.
  expect(stillAsked(run(2, [], offer), 0, LongEmber)).toBeNull();
  expect(stillAsked(run(2, [], offer), 1, null)).toBeNull();
});

it('la savia de cualquier planta despierta sube y acaba en el corazón, y quien no da savia no la suelta', () => {
  for (const [name, kind] of Object.entries(EnemyKind)) {
    const thrown: { x: number; y: number; vx: number; vy: number; g: number; life: number }[] = [];
    const fx = {
      add: (clip: string, x: number, y: number, how: object) => {
        if (clip === 'sap.drop') thrown.push({ x, y, ...how } as (typeof thrown)[number]);
      },
      puff() {},
      flash() {},
      jolt() {},
    } as unknown as Fx;
    ENEMY_CARDS[kind].death.show?.(fx, 120, 60, kind);
    expect([name, thrown.length > 0]).toEqual([name, ENEMIES[kind].family === 'awakened']);
    for (const { x, y, vx, vy, g, life } of thrown) {
      expect(vy).toBeLessThan(-y / life);
      expect(x + vx * life).toBeCloseTo(0);
      expect(y + vy * life + (g * life ** 2) / 2).toBeCloseTo(0);
    }
  }
});

it('la bomba que llega más lejos se ve más ancha', () => {
  const { clip } = cardOf({ type: Ev.Boom, x: 0, y: 0, a: 0, target: 0 }) as { clip: (a: number) => string };
  const further = Math.round(computeStats([HeavyPulp]).bombRadius - BOMB.radius);
  expect([clip(0), clip(further)]).toEqual(['bomb.boom', 'blast.wide']);
});

it('cada dibujo de la página borra el de antes, y el nuevo tiene el sitio que se pide', () => {
  const done: string[] = [];
  const canvas = (): object => ({
    width: 300,
    height: 150,
    getContext() {
      const { width, height } = this as { width: number; height: number };
      return {
        clearRect: () => void done.push('clear'),
        drawImage: (_: unknown, x: number, y: number) => void done.push(`${width}x${height} at ${x},${y}`),
      };
    },
  });
  vi.stubGlobal('document', { createElement: canvas });
  const icons = new Icons({ image: () => ({ width: 10, height: 13 }) } as unknown as Assets);
  icons.paint(icons.make('upgrade.longEmber', 20), 'upgrade.hardGrain');
  vi.unstubAllGlobals();
  expect(done).toEqual(['clear', '20x20 at 5,3', 'clear', '20x20 at 5,3']);
});

it('la mejora que toma cualquiera se ve donde está, y no la que ya traía quien entra', () => {
  vi.stubGlobal('document', { hidden: false });
  const { host, game, shown, controls, deliver } = table();
  host.world.addPlayer(1).mover.x = -90;
  // Each piece of news is seen with the snapshot that comes after it.
  const run = (...players: [id: number, upgrades: number][]): void => {
    game.updateRun({
      difficulty: Difficulty.Normal,
      stretch: 0,
      since: 1,
      biome: Biome.Forest,
      lands: [],
      roads: [],
      ahead: null,
      seeds: USUAL_SEEDS,
      leader: 0,
      sap: 5,
      boons: [],
      choice: [],
      iced: storeOf(0, 0, 0),
      dimmed: [],
      luck: false,
      resumes: false,
      village: RUINS,
      tale: null,
      players: players.map(([id, count]) => ({
        id,
        guest: Guest.Usual,
        hat: null,
        upgrades: OFFERED.slice(0, count),
        offer: [],
        vote: null,
        road: null,
        ready: false,
      })),
    });
    deliver(8);
  };
  const seen = (): number => shown.splice(0).filter((act) => act === UPGRADED).length;
  game.welcome(0, 2);
  run([0, 1]);
  deliver(4);
  run([0, 1], [1, 2]);
  expect(seen()).toBe(0);
  run([0, 1], [1, 3]);
  expect([seen(), places.upgrade.x]).toEqual([1, -90]);
  // Where they see themselves, which is not yet where the server has them.
  controls.mx = 127;
  const { mover } = game as unknown as { mover: { x: number } };
  /** Where they are when it is seen, and where the server has them. */
  const way: number[] = [];
  game.onRun = () => void way.push(mover.x, game.latest!.players[0].x);
  for (let i = 0; i < 6; i++) game.frame(1 / 30);
  run([0, 2], [1, 3]);
  expect(way[0]).toBeGreaterThan(way[1] + 5);
  expect([seen(), places.upgrade.x]).toEqual([1, way[0]]);
  run([0, 2], [1, 3]);
  // Nobody looks at the page, and it would come out later.
  vi.stubGlobal('document', { hidden: true });
  run([0, 3], [1, 3]);
  expect(seen()).toBe(0);
  vi.stubGlobal('document', { hidden: false });
  // Another game.
  run([0, 0], [1, 0]);
  expect(seen()).toBe(0);
  game.welcome(0, 2);
  run([0, 3], [1, 3]);
  expect(seen()).toBe(0);
  vi.unstubAllGlobals();
});
