import { beforeEach, expect, it, vi } from 'vitest';
import { Biome, Difficulty, NIGHT_TICKS, Phase, TICK_RATE, runState, type BiomeId, type RunState } from '@ce/shared';
import { biomeNews } from '../src/alerts.ts';
import { onlyKnownRun } from '../src/known.ts';
import { heardOf, table } from './table.ts';

const saidOf = (biome: BiomeId, day: number): string => heardOf(biomeNews(biome, day));
const sunrise = (day: number): string => `Día ${day}. La bestia sigue en pie: mejora su caparazón con Q`;

let tab: { hidden: boolean };
beforeEach(() => vi.stubGlobal('document', (tab = { hidden: false })));

const run = (biome: BiomeId): RunState => ({
  difficulty: Difficulty.Normal,
  stretch: biome === Biome.Forest ? 0 : 1,
  since: 1,
  biome,
  leader: 0,
  sap: 0,
  boons: [],
  choice: [],
  luck: false,
  players: [],
});

/** As the link brings it: what the server says of the run goes before the snapshot of that moment. */
function sailing() {
  const t = table();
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
  const dawn = (biome: BiomeId): void => {
    t.host.world.route = biome;
    Object.assign(t.host.world, { night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    deliver(20);
  };
  // Whoever comes in sees at once what there was before.
  deliver(10);
  return { ...t, deliver, dawn };
}

it('cada bioma dice su nombre y lo que cambia, y el bosque, que todo es como siempre', () => {
  const says = (biome: BiomeId, day: number): unknown[] => biomeNews(biome, day).toReversed();
  expect(says(Biome.Volcano, 2)).toEqual(['Volcán', 5, 'Día 2: las plantas crecen deprisa y maduran de más enseguida']);
  expect(says(Biome.Ice, 3)).toEqual([
    'Tierras heladas',
    5,
    'Día 3: las plantas crecen despacio y aguantan mucho maduras',
  ]);
  expect(says(Biome.Forest, 4)).toEqual(['Bosque', 5, 'Día 4: las plantas crecen como siempre']);
});

it('al amanecer en otro sitio se dice cuál, en lugar de solo el día', () => {
  const { banners, dawn } = sailing();
  dawn(Biome.Volcano);
  expect(banners).toEqual([sunrise(2), saidOf(Biome.Volcano, 2)]);
  dawn(Biome.Volcano);
  // The same place: nobody has to be told again.
  expect(banners.slice(2)).toEqual([sunrise(3)]);
  dawn(Biome.Forest);
  expect(banners.at(-1)).toBe(saidOf(Biome.Forest, 4));
});

it('en el bosque de siempre no se dice nada nuevo', () => {
  const { banners, deliver, dawn } = sailing();
  deliver(60);
  dawn(Biome.Forest);
  expect(banners).toEqual([sunrise(2)]);
});

it('se dice a quien entra a mitad, a quien vuelve y a quien no miraba, cuando mira', () => {
  const { game, banners, deliver, dawn } = sailing();
  tab.hidden = true;
  dawn(Biome.Ice);
  expect(banners).toEqual([]);
  tab.hidden = false;
  deliver(2);
  expect(banners).toEqual([saidOf(Biome.Ice, 2)]);
  deliver(40);
  expect(banners).toHaveLength(1);
  game.welcome(0, 2);
  game.updateRun(run(Biome.Ice));
  deliver(4);
  expect(banners).toEqual([saidOf(Biome.Ice, 2), saidOf(Biome.Ice, 2)]);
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
  expect(again(Biome.Volcano)).toEqual([saidOf(Biome.Volcano, 1)]);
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
  expect(banners).toEqual(['Dificultad alta', saidOf(Biome.Ice, 3)]);
});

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
});

it('un bioma que esta versión no tiene es el bosque, y el juego sigue', () => {
  expect(onlyKnownRun(run(99 as BiomeId)).biome).toBe(Biome.Forest);
  for (const biome of Object.values(Biome)) expect(onlyKnownRun(run(biome)).biome).toBe(biome);
});
