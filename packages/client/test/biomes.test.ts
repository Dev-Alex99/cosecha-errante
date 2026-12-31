import { beforeEach, expect, it, vi } from 'vitest';
import {
  Biome,
  DAY_TICKS,
  Difficulty,
  Leg,
  NIGHT_TICKS,
  Phase,
  RUINS,
  USUAL_SEEDS,
  STOP,
  TICK_RATE,
  runState,
  sec,
  type BiomeId,
  type RunState,
  storeOf,
} from '@ce/shared';
import { SETS_OFF, biomeNews } from '../src/alerts.ts';
import { NEXT } from '../src/entities/pass.ts';
import { PASS_NEWS, pass } from '../src/entities/passing.ts';
import { fallsFor, passing } from '../src/passing.ts';
import { onlyKnownRun } from '../src/known.ts';
import { heardOf, table } from './table.ts';

const saidOf = (biome: BiomeId, stretch: number): string => heardOf(biomeNews(biome, stretch));
const sunrise = (day: number): string => `Día ${day}. La bestia sigue en pie`;
/** Those of the end of a last night, the village and the dawn after it. */
const crossed = (day: number, last = false): string[] => [
  heardOf(last ? PASS_NEWS.lastOfAll : PASS_NEWS.lastNight),
  heardOf(PASS_NEWS.opens),
  heardOf(PASS_NEWS.village),
  sunrise(day),
];

let tab: { hidden: boolean };
beforeEach(() => vi.stubGlobal('document', (tab = { hidden: false })));

const run = (biome: BiomeId): RunState => ({
  difficulty: Difficulty.Normal,
  stretch: biome === Biome.Forest ? 0 : 1,
  since: 1,
  biome,
  lands: [],
  roads: [],
  ahead: null,
  seeds: USUAL_SEEDS,
  leader: 0,
  sap: 0,
  boons: [],
  choice: [],
  iced: storeOf(0, 0, 0),
  dimmed: [],
  luck: false,
  resumes: false,
  village: RUINS,
  tale: null,
  players: [],
});

/** As the link brings it: what the server says of the run goes before the snapshot of that moment. */
function sailing() {
  const t = table();
  t.game.journey = { passing, fallsFor };
  t.game.welcome(0, 2);
  let last = '';
  const deliver = (steps: number): void => {
    for (let i = 0; i < steps; i++) {
      const now = runState(t.host.world, 0);
      if (JSON.stringify(now) !== last) t.game.updateRun(now);
      last = JSON.stringify(now);
      t.deliver(1);
    }
  };
  /** The beast goes over a pass and down to the village. */
  const goDown = (biome: BiomeId): void => {
    t.host.world.route = biome;
    Object.assign(t.host.world, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 5, enemies: [], food: 60 });
    // And lies down there.
    deliver(STOP.arrives + 20 + pass.liesDown.after);
  };
  /** And then the day of the village ends, and beyond it there is that one. `reads`: how many steps go by after it. */
  const dawn = (biome: BiomeId, reads = (NEXT + 1.6) * TICK_RATE): void => {
    goDown(biome);
    Object.assign(t.host.world, { clock: DAY_TICKS - 5, choice: [] });
    deliver(reads);
  };
  // Whoever comes in sees at once what there was before.
  deliver(10);
  return { ...t, deliver, goDown, dawn };
}

it('cada bioma dice su nombre y lo que cambia, y el bosque, que todo es como siempre', () => {
  const says = (biome: BiomeId, stretch: number): unknown[] => biomeNews(biome, stretch).slice(0, 3).toReversed();
  expect(says(Biome.Volcano, 1)).toEqual([
    'Volcán',
    5,
    'Etapa 2 de 3: las plantas crecen deprisa y maduran de más enseguida',
  ]);
  expect(says(Biome.Ice, 2)).toEqual([
    'Tierras heladas',
    5,
    'Etapa 3 de 3: las plantas crecen despacio y aguantan mucho maduras',
  ]);
  expect(says(Biome.Forest, 0)).toEqual(['Bosque', 5, 'Etapa 1 de 3: las plantas crecen como siempre']);
});

it('al cruzar un paso se dice que se abre, y luego en qué etapa se está y qué cambia', () => {
  const { banners, dawn } = sailing();
  dawn(Biome.Volcano, 20);
  expect(banners).toEqual(crossed(2));
  dawn(Biome.Volcano);
  // The first one had no time to say it: only where they are now.
  const after = banners.slice(4).filter((said) => !/^(Lo decidió la suerte|¡Bestia contenta)/.test(said));
  expect(after).toEqual([...crossed(3), saidOf(Biome.Volcano, 2)]);
});

it('en el pueblo no se está en ninguna etapa, tampoco al llegar de otra tierra ni al entrar entonces', () => {
  const { game, host, banners, deliver, goDown, dawn } = sailing();
  dawn(Biome.Volcano);
  banners.length = 0;
  goDown(Biome.Volcano);
  deliver(3 * TICK_RATE);
  expect(banners.filter((said) => said.startsWith('Etapa') || said.includes(': las plantas'))).toEqual([]);
  banners.length = 0;
  game.welcome(0, 2);
  game.updateRun(runState(host.world, 0));
  deliver(3 * TICK_RATE);
  expect(banners).toEqual([]);
});

it('el mapa del viaje sale después de lo que se dice de cada tierra y del pueblo', () => {
  const { mapped, deliver, dawn } = sailing();
  deliver(4);
  expect(mapped).toEqual([heardOf(SETS_OFF)]);
  dawn(Biome.Volcano);
  expect(mapped.slice(1)).toEqual([heardOf(PASS_NEWS.village), saidOf(Biome.Volcano, 1)]);
});

it('la interfaz sabe qué tierras tiene el viaje, por dónde va y cómo está el pueblo', () => {
  const { host, journeys, deliver } = sailing();
  deliver(4);
  const { lands, stretch, village } = runState(host.world, 0);
  expect(journeys.at(-1)).toMatchObject({ lands, stretch, village });
  expect(lands).toHaveLength(3);
});

it('en el mismo sitio de siempre también se dice que es otra etapa', () => {
  const { banners, deliver, dawn } = sailing();
  deliver(60);
  expect(banners).toEqual([]);
  dawn(Biome.Forest);
  expect(banners).toEqual([...crossed(2), saidOf(Biome.Forest, 1)]);
});

it('se dice a quien entra a mitad, a quien vuelve y a quien no miraba, cuando mira', () => {
  const { game, banners, deliver, dawn } = sailing();
  tab.hidden = true;
  dawn(Biome.Ice);
  expect(banners).toEqual([]);
  tab.hidden = false;
  deliver(2);
  expect(banners).toEqual([saidOf(Biome.Ice, 1)]);
  deliver(40);
  expect(banners).toHaveLength(1);
  game.welcome(0, 2);
  game.updateRun(run(Biome.Ice));
  deliver(4);
  expect(banners).toEqual([saidOf(Biome.Ice, 1), saidOf(Biome.Ice, 1)]);
});

it('otra travesía vuelve a empezar: se dice donde está, también si es el mismo sitio, y del bosque no hace falta', () => {
  const { host, banners, deliver, dawn } = sailing();
  dawn(Biome.Volcano);
  const again = (route: BiomeId): string[] => {
    host.world.phase = Phase.Lost;
    host.world.route = route;
    deliver(20);
    host.command(0, { t: 'restart' });
    banners.length = 0;
    deliver(20);
    return [...banners];
  };
  expect(again(Biome.Volcano)).toEqual([saidOf(Biome.Volcano, 0)]);
  expect(again(Biome.Forest)).toEqual([]);
});

it('a quien llega con la travesía acabada no se le dice: ya no se juega con esa regla', () => {
  const { game, host, banners, deliver } = sailing();
  host.world.biome = Biome.Ice;
  host.world.phase = Phase.Lost;
  game.welcome(0, 2);
  deliver(20);
  expect(banners).toEqual([]);
});

it('quien entra tarde a una partida en alta lee primero la dificultad y luego el bioma, sin que uno tape al otro', () => {
  const { game, host, banners, deliver } = sailing();
  Object.assign(host.world, { biome: Biome.Ice, difficulty: Difficulty.Hard, day: 3 });
  banners.length = 0;
  // Its page has just opened.
  Object.assign(game, { phase: -1 });
  game.welcome(0, 2);
  game.updateRun({ ...run(Biome.Ice), difficulty: Difficulty.Hard });
  deliver(20);
  expect(banners).toEqual(['Dificultad alta']);
  deliver(3 * TICK_RATE);
  expect(banners).toEqual(['Dificultad alta', saidOf(Biome.Ice, 0)]);
});

it.each([Leg.LastNight, Leg.Return])(
  'quien entra en plena pelea por el paso ve al jefe, y no las letras (%s)',
  (leg) => {
    const { game, host, banners, deliver } = sailing();
    Object.assign(host.world, { biome: Biome.Volcano, stretch: 2, leg, night: true, clock: sec(8) });
    banners.length = 0;
    game.welcome(0, 2);
    game.updateRun({ ...run(Biome.Volcano), stretch: 2, difficulty: Difficulty.Hard });
    deliver(2 * TICK_RATE);
    expect(banners).toEqual([]);
  },
);

it('si la derrota y la partida nueva llegan juntas, nadie ve ni lee el bioma de la anterior en la nueva', () => {
  const { game, host, link, drawn, banners, deliver, dawn } = sailing();
  dawn(Biome.Volcano);
  deliver(60);
  // The network stops, the beast dies, somebody starts again, and then everything comes at once.
  const late: (() => void)[] = [];
  const send = link.onSnapshot;
  link.onSnapshot = (data) => void late.push(() => send(data));
  const updateRun = game.updateRun.bind(game);
  game.updateRun = (now) => void late.push(() => updateRun(now));
  host.world.phase = Phase.Lost;
  deliver(3);
  host.world.route = Biome.Forest;
  host.command(0, { t: 'restart' });
  deliver(3);
  banners.length = 0;
  drawn.length = 0;
  Object.assign(game, { updateRun });
  link.onSnapshot = send;
  for (const one of late) one();
  deliver(40);
  expect(banners).toEqual([]);
  const seen = drawn.map((f) => ({ ...(f!.t < 1 ? f!.a : f!.b), biome: f!.biome }));
  const wrong = seen.filter(({ phase, day, biome }) => phase === Phase.Playing && day === 1 && biome !== Biome.Forest);
  expect(wrong).toEqual([]);
  expect(drawn.at(-1)!.biome).toBe(Biome.Forest);
});

it('el paisaje es el del momento que se dibuja: cambia con el amanecer y no con la noticia', () => {
  const { drawn, dawn } = sailing();
  drawn.length = 0;
  dawn(Biome.Ice);
  const biomeOn = (day: number): Set<BiomeId> =>
    new Set(drawn.flatMap((f) => (f && (f.t < 1 ? f.a : f.b).day === day ? [f.biome] : [])));
  expect(biomeOn(1)).toEqual(new Set([Biome.Forest]));
  expect(biomeOn(2)).toEqual(new Set([Biome.Ice]));
  // Which one comes is known since before: what is seen of it has to arrive.
  expect(new Set(drawn.map((f) => f!.stretch))).toEqual(new Set([0, 1]));
});

it('un bioma que esta versión no tiene es el bosque, y el juego sigue', () => {
  expect(onlyKnownRun(run(99 as BiomeId)).biome).toBe(Biome.Forest);
  for (const biome of Object.values(Biome)) expect(onlyKnownRun(run(biome)).biome).toBe(biome);
  // Of the one that comes there is nothing to bring then.
  const comes = (ahead: number | null) => onlyKnownRun({ ...run(Biome.Forest), ahead: ahead as BiomeId | null }).ahead;
  expect([comes(99), comes(null), comes(Biome.Ice)]).toEqual([null, null, Biome.Ice]);
});
