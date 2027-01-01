import { expect, it, vi } from 'vitest';
import {
  BARN,
  CHILI_CONE,
  CROPS,
  Crop,
  EnemyKind,
  USUAL_SEEDS,
  type CropKind,
  type Seeds,
  Ev,
  Leg,
  Phase,
  Stage,
  Upgrade,
  computeStats,
  type EnemyView,
  type Snapshot,
  type UpgradeId,
  storeOf,
} from '@ce/shared';
import {
  SAP_NEWS,
  alarmText,
  bossOf,
  clockText,
  heapsOf,
  isTight,
  lostText,
  nestText,
  newsOf,
  offerText,
  plotText,
  sapText,
  spillText,
  storeText,
} from '../src/alerts.ts';
import { hintText } from '../src/hint.ts';
import './all-cards.ts';
import { nameWith, unname } from '../src/input.ts';

it('avisa de las plantas que nadie atiende, por su nombre o cuántas son', () => {
  const with_ = (...enemies: Partial<EnemyView>[]): Snapshot =>
    ({ phase: Phase.Playing, enemies: new Map(enemies.map((e, i) => [i, e])) }) as unknown as Snapshot;
  const tick = { kind: EnemyKind.Tick, state: 'walk' },
    chili = { kind: EnemyKind.Chili, state: 'loose' },
    corn = { kind: EnemyKind.Corn, state: 'gnaw' };
  expect(alarmText(with_(tick, { ...chili, state: 'walk' }))).toBe('');
  expect(alarmText(with_(tick, chili))).toBe('¡Chile va al corazón! Acércate');
  expect(alarmText(with_(chili, tick, corn))).toBe('¡2 plantas van al corazón! Acércate');
  // The light is already taking them.
  // Whoever is on the ground cannot go.
  expect(alarmText(with_(chili), { downed: true })).toBe('¡Chile va al corazón!');
  expect(alarmText(with_(chili), { downed: false })).toBe('¡Chile va al corazón! Acércate');
  expect(alarmText({ ...with_(chili), phase: Phase.Won })).toBe('');
});

it('dice cuánto hay en el almacén y, cuando algo no cabe, qué pasa con ello', () => {
  expect(storeText([2, 1, 0], BARN, false)).toBe(`Almacén 3/${BARN}`);
  expect(storeText([BARN, 0, 0], BARN, false)).toBe(`Almacén ${BARN}/${BARN}`);
  // What is under the ice takes room, and it is said apart: it cannot be used.
  expect(storeText([1, 0, 0], BARN - 3, false, [2, 1, 0])).toBe(`Almacén 4/${BARN} · 3 en el hielo`);
  expect(storeText([BARN - 1, 0, 0], BARN, true)).toBe(
    `Almacén ${BARN - 1}/${BARN} · lo que no cabe cae al suelo y dura 25 s`,
  );
});

/** A heap for each one, which stays or runs out. */
const lying = (...heaps: boolean[]): Snapshot['pickups'] =>
  new Map(heaps.map((stays, id) => [id, { id, crop: Crop.Corn, x: 0, y: 0, units: 1, going: 0, stays }]));

it('el almacén lleno solo importa si hay algo que no cabe', () => {
  const full = [BARN - 1, 1, 0],
    almost = [BARN - 2, 1, 0],
    none = lying(),
    one = lying(false);
  // As a game starts.
  expect(isTight(full, BARN, none, 0)).toBe(false);
  expect(isTight(full, BARN, none, 1)).toBe(true);
  expect(isTight(full, BARN, one, 0)).toBe(true);
  // What a boss left waits for as long as it takes.
  expect(isTight(full, BARN, lying(true), 0)).toBe(false);
  // What fits is not news, and what is on the ground can be picked up.
  expect(isTight(almost, BARN, one, 0)).toBe(false);
  expect(isTight(almost, BARN, none, 1)).toBe(false);
  expect(isTight(almost, BARN, none, 2)).toBe(true);
});

it('antes de cosechar dice lo que no cabe', () => {
  expect(spillText(3, [BARN - 3, 0, 0], BARN)).toBe('');
  expect(spillText(3, [BARN - 1, 0, 0], BARN)).toBe(' · caben 1 de 3');
  expect(spillText(3, [BARN, 0, 0], BARN)).toBe(' · al suelo: no cabe');
});

it('junto a una parcela dice qué hará la tecla allí', () => {
  const says = (stage: number, stock = storeOf(0, 0, 0), mine: UpgradeId[] = [], frozen = false): string =>
    plotText({ stage, crop: Crop.Corn, frozen, wild: false }, stock, 'chile', computeStats(mine), BARN);
  expect(says(Stage.Empty)).toBe('E · Plantar chile');
  expect(says(Stage.Dry)).toBe('E · Regar maíz');
  expect(says(Stage.Ripe)).toBe('E · Cosechar maíz');
  expect(says(Stage.Restless)).toBe('E · ¡Arrancar maíz ya! (doble)');
  expect(says(Stage.Restless, [BARN - 4, 0, 0])).toBe('E · ¡Arrancar maíz ya! (doble) · caben 4 de 6');
  expect(says(Stage.Ripe, [0, 0, 0], [], true)).toBe('E · Deshelar maíz');
  expect(says(Stage.Empty, [0, 0, 0], [], true)).toBe('E · Deshelar la tierra');
  // It counts with what whoever looks gets out of it.
  expect(says(Stage.Restless, [BARN - 7, 0, 0], [Upgrade.GoodHand])).toBe(
    'E · ¡Arrancar maíz ya! (triple) · caben 7 de 9',
  );
  // What was watered to grow wild gives more to anybody.
  const wild = { stage: Stage.Restless, crop: Crop.Corn, frozen: false, wild: true };
  expect(plotText(wild, [BARN - 7, 0, 0], 'chile', computeStats([]), BARN)).toBe(
    'E · ¡Arrancar maíz ya! (doble y 2 más) · caben 7 de 8',
  );
  expect(says(Stage.Dry, [0, 0, 0], [Upgrade.Patience])).toBe('E · Regar maíz: inquieta 9 s');
  // Between two thumbs there is room for one line.
  const thumbs = () => null;
  nameWith(thumbs, true);
  expect(plotText(wild, [BARN - 7, 0, 0], 'chile', computeStats([]), BARN)).toBe(
    '¡Arrancar ya! (doble y 2 más) · caben 7',
  );
  expect(says(Stage.Ripe, [BARN, 0, 0])).toBe('Cosechar maíz · no cabe');
  unname(thumbs);
});

it('con la carretilla, cuenta todo lo que va a salir del bancal', () => {
  const ripe = { stage: Stage.Ripe, crop: Crop.Chili, frozen: false, wild: false },
    plots = [ripe, ripe, ripe, ripe];
  const says = (mine: UpgradeId[], stock: number[]): string =>
    hintText({
      s: { phase: Phase.Playing, night: false, enemies: new Map() },
      farm: { plots, stock },
      me: { x: 0, y: 0, downed: false },
      plot: 1,
      mouth: null,
      door: null,
      crop: Crop.Chili,
      seeds: USUAL_SEEDS,
      stats: computeStats(mine),
      shell: { barn: BARN },
    } as unknown as Parameters<typeof hintText>[0]);
  const one = CROPS[Crop.Chili].yield,
    stock = [BARN - one, 0, 0];
  expect(says([], stock)).toBe('E · Cosechar chile');
  expect(says([Upgrade.Barrow], stock)).toBe(`E · Cosechar chile · caben ${one} de ${3 * one}`);
  expect(says([Upgrade.Barrow], [BARN - 3 * one, 0, 0])).toBe('E · Cosechar chile');
});

it('entre una parcela y un nido, habla de la parcela', () => {
  const s = {
    phase: Phase.Playing,
    night: false,
    enemies: new Map([[1, { kind: EnemyKind.Nest, state: 'shut', x: 0, y: 10 } as EnemyView]]),
  };
  const plots = [{ stage: Stage.Dry, crop: Crop.Corn, frozen: false, wild: false }];
  const says = (plot: number): string =>
    hintText({
      s,
      farm: { plots, stock: [2, 2, 2] },
      me: { x: 0, y: 0, downed: false },
      plot,
      mouth: null,
      door: null,
      crop: Crop.Chili,
      seeds: USUAL_SEEDS,
      stats: computeStats([]),
      shell: { barn: BARN },
    } as unknown as Parameters<typeof hintText>[0]);
  expect(says(0)).toBe('E · Regar maíz');
  expect(says(-1)).toBe('Clic der. · Abrir el nido con chile');
});

it('junto a un nido cerrado dice qué lo abre, solo de día', () => {
  const at = (x: number, o: Partial<EnemyView> = {}, night = false) => ({
    night,
    enemies: new Map([[1, { kind: EnemyKind.Nest, state: 'shut', x, y: 10, ...o } as EnemyView]]),
  });
  const full = [2, 2, 2];
  const says = (one: ReturnType<typeof at>, stock: number[], crop: CropKind, seeds: Seeds = USUAL_SEEDS): string =>
    nestText(one, stock, { x: 0, y: 10 }, crop, seeds);
  expect(says(at(40), full, Crop.Chili)).toBe('Clic der. · Abrir el nido con chile');
  expect(says(at(40), full, Crop.Pumpkin)).toBe('Clic der. · Abrir el nido con calabaza');
  // What bounces, and what there is none of.
  expect(says(at(40), full, Crop.Corn)).toBe('Nido: ábrelo con chile o calabaza');
  expect(says(at(40), [2, 0, 2], Crop.Chili)).toBe('Nido: ábrelo con chile o calabaza');
  expect(says(at(CHILI_CONE.range + 1), full, Crop.Chili)).toBe('');
  expect(says(at(40, { state: 'open' }), full, Crop.Chili)).toBe('');
  expect(says(at(40, { kind: EnemyKind.Tick }), full, Crop.Chili)).toBe('');
  expect(says(at(40, {}, true), full, Crop.Chili)).toBe('');
  // An onion does nothing to it, and it never asks for a crop that stayed at home.
  const some = [1, 1, 1, 1];
  expect(says(at(40), some, Crop.Onion, [Crop.Onion, Crop.Chili, Crop.Pumpkin])).toBe(
    'Nido: ábrelo con chile o calabaza',
  );
  expect(says(at(40), some, Crop.Onion, [Crop.Corn, Crop.Onion, Crop.Pumpkin])).toBe('Nido: ábrelo con calabaza');
  expect(says(at(40), some, Crop.Corn, [Crop.Corn, Crop.Chili, Crop.Onion])).toBe('Nido: ábrelo con chile');
});

it('anuncia en grande la noche, el amanecer, una planta que despierta y un nido que se abre de día', () => {
  const news = (type: number, a: number, night = false, offered = true) =>
    newsOf({ type, x: 0, y: 0, a, target: 0 }, night, offered);
  expect(news(Ev.Night, 2)).toEqual(['Vienen por el calor de la bestia', 2.4, 'Noche 2']);
  expect(news(Ev.Dawn, 3)).toEqual(['La bestia sigue en pie: mejora su caparazón con Q', 3.5, 'Día 3']);
  // One day the shell has it all.
  expect(news(Ev.Dawn, 9, false, false)).toEqual(['La bestia sigue en pie', 3.5, 'Día 9']);
  // What is good to know does not take the place of a danger.
  expect(news(Ev.Awaken, Crop.Chili)).toEqual(['¡Chile despierta!', 1.6, '', false, true]);
  expect(news(Ev.Kill, EnemyKind.Nest)).toEqual(['¡Nido abierto! Estos ya no vendrán de noche', 2]);
  expect(news(Ev.Kill, EnemyKind.Nest, true)).toBeNull();
  expect(news(Ev.Kill, EnemyKind.Tick)).toBeNull();
  expect(news(Ev.Boom, EnemyKind.Nest)).toBeNull();
});

it('la primera savia dice de dónde sale y para qué sirve, también cuando ya trae una mejora', () => {
  expect(SAP_NEWS).toBe('Las plantas despiertas dejan savia al morir. Con 2, cada uno elige una mejora');
  expect(offerText(false)).toBe('¡Savia! Elige una mejora con Q');
  expect(offerText(true)).toBe('Las plantas despiertas dejan savia al morir: elige una mejora con Q');
});

it('de la savia dice cuánta falta para la próxima mejora, nada cuando ya no queda ninguna, y mientras espera una, con qué tecla se elige', () => {
  const says = [0, 1, 2, 4, 5, 9, 12].map((sap) => sapText({ sap, waiting: 0 }, true));
  expect(says).toEqual(['', 'Savia 1/2', 'Savia 2/5', 'Savia 4/5', 'Savia 5/9', '', '']);
  expect(sapText({ sap: 2, waiting: 1 }, true)).toBe('Q · Elige una mejora');
  expect(sapText({ sap: 5, waiting: 2 }, true)).toBe('Q · Elige una mejora (2)');
  // The key is for the shell first.
  expect(sapText({ sap: 5, waiting: 2 }, false)).toBe('Elige una mejora (2)');
});

it('el reloj dice qué falta: en el paso, la última noche, y en ella, para ganar', () => {
  const at = (change: Partial<Snapshot>, last = false): string =>
    clockText(
      {
        phase: Phase.Playing,
        leg: Leg.Road,
        food: 50,
        night: false,
        day: 3,
        enemies: new Map(),
        ...change,
      } as Snapshot,
      20,
      last,
    );
  expect(at({})).toBe('Día 3 · anochece en 20s');
  expect(at({ night: true })).toBe('Noche 3 · amanece en 20s');
  expect(at({ food: 0 })).toContain('no camina');
  expect(at({ leg: Leg.Pass })).toBe('En el paso · la última noche en 20s');
  expect(at({ leg: Leg.Village })).toBe('En el pueblo · salimos en 20s');
  // Whoever gets there at night does not win at that dawn.
  expect(at({ leg: Leg.Pass, night: true })).toBe('Noche 3 · amanece en 20s');
  expect(at({ leg: Leg.LastNight, night: true })).toBe('Última noche · amanece en 20s');
  // That of the last stretch.
  expect(at({ leg: Leg.LastNight, night: true }, true)).toBe('Última noche · ganas en 20s');
  // There is nowhere to walk to.
  expect(at({ leg: Leg.LastNight, night: true, food: 0 }, true)).toBe('¡Tiene hambre! · ganas en 20s');
  expect(at({ leg: Leg.Pass, food: 0 })).toBe('¡La bestia tiene hambre!');
  const enemies = new Map([[1, { kind: EnemyKind.NestQueen }]]) as unknown as Snapshot['enemies'];
  const late = clockText({ phase: Phase.Playing, food: 50, leg: Leg.LastNight, night: true, enemies } as Snapshot, 0);
  expect(late).toBe('Última noche · ¡la Reina muerde cada vez más fuerte!');
  expect(at({ leg: Leg.LastNight, night: true, enemies })).toBe('Última noche · amanece cuando caiga la Reina');
  expect(at({ leg: Leg.LastNight, phase: Phase.Won, food: 0 })).toBe('¡Amaneció!');
});

it('al perder dice hasta dónde se llegó', () => {
  const s = { leg: Leg.Road, progress: 0.426, day: 2 } as Snapshot;
  expect(lostText(s, true)).toBe('Llegaste a la etapa 1 de 3 y al 43% de su camino, el día 2.');
  expect(lostText({ ...s, leg: Leg.Pass, day: 6 }, false, 1)).toBe(
    'Llegaron a la etapa 2 de 3 y hasta su paso, el día 6. Faltaba la última noche.',
  );
  const nights = [1, 2].map((stretch) => lostText({ ...s, leg: Leg.LastNight, day: 9 }, true, stretch));
  expect(nights[0]).toBe('Llegaste a la etapa 2 de 3, y cayó en su última noche, la 9.');
  expect(nights[1]).toContain('Faltó muy poco');
  expect(lostText(null, true)).toBe('');
});

it('lo que dejó un jefe no mete prisa: con el almacén lleno se dice que espera, sin avisar de que algo se pierde', () => {
  const pickups = lying(true, true, false);
  expect([heapsOf(pickups, true), heapsOf(pickups, false)]).toEqual([2, 1]);
  const full = [BARN, 0, 0];
  expect(storeText(full, BARN, false, [], true)).toBe(
    `Almacén ${BARN}/${BARN} · lo que dejó el jefe espera en el suelo`,
  );
  // What runs out goes first.
  expect(storeText(full, BARN, true, [], true)).toBe(storeText(full, BARN, true));
  // Between two thumbs there is room for a line.
  const names = () => null;
  nameWith(names, true);
  const said = [true, false].map((tight) => storeText(full, BARN, tight, [], true));
  unname(names);
  expect(said).toEqual([`Almacén ${BARN}/${BARN} · lo demás, al suelo`, `Almacén ${BARN}/${BARN}`]);
});

it('goes through the enemies of a snapshot once, however many times somebody asks', () => {
  const of = (...kinds: EnemyKind[]) => {
    const enemies = new Map(kinds.map((kind, id) => [id, { id, kind, state: 'loose' } as EnemyView]));
    return { s: { phase: Phase.Playing, enemies }, looks: vi.spyOn(enemies, 'values') };
  };
  const quiet = of(EnemyKind.Tick, EnemyKind.Chili),
    last = of(EnemyKind.Tick, EnemyKind.NestQueen);
  for (let i = 0; i < 3; i++) {
    expect(bossOf(quiet.s)).toBeNull();
    expect(alarmText(quiet.s)).toContain('Chile');
    // Each snapshot has its own.
    expect(bossOf(last.s)?.id).toBe(1);
    expect(alarmText(last.s)).toBe('');
  }
  expect(quiet.looks).toHaveBeenCalledTimes(2);
  expect(last.looks).toHaveBeenCalledTimes(2);
});
