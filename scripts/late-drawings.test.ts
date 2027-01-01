import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACKS, type PackName } from '../packages/client/src/art/drawing.ts';
import { OF_THE_SCENE } from '../packages/client/src/coming.ts';
import type { Later } from '../packages/client/src/download.ts';
import { Biome, type BiomeId } from '../packages/shared/src/index.ts';
import { SCENARIOS, type ScenarioName } from '../packages/shared/src/scenarios.ts';
import { ScenarioServer } from './ver/server.ts';
import { Session } from './ver/session.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

/**
 * Nobody waits for a drawing, so the game has to be there without it. Each scenario is played with only the first pack,
 * and the rest come one by one in the middle: whatever takes one for granted stops the screen, and fails here.
 */

const ROOT = resolve(import.meta.dirname, '..');
const [, ...REST] = PACKS;
/** Those of a game. Nobody plays in the scene that opens it, which has its own tests: scripts/live/entrance.ts. */
const LATER = REST.filter((name) => !(OF_THE_SCENE as readonly string[]).includes(name));
const packed = (pack: PackName): string[] =>
  Object.keys(
    (JSON.parse(readFileSync(join(ROOT, `packages/client/src/art/packed/${pack}.json`), 'utf8')) as { clips: object })
      .clips,
  );
const LATE = new Map(LATER.flatMap((pack) => packed(pack).map((clip) => [clip, pack] as const)));
/** A frame of these, in ms: nobody looks at them. */
const FRAME = 100;

/** Together they ask for every late clip that any scenario does. In CI all of them are played, and see that it is so. */
const ENOUGH: readonly ScenarioName[] = [
  'anochecer',
  'eleccion',
  'caparazon',
  'mejoras-noche',
  'reina',
  'reina-48',
  'avisos',
  'reina-furiosa',
  'eleccion-4',
  'enemigos',
  'rescoldo',
  'rescoldo-placa',
  'rescoldo-lava',
  'rescoldo-corazon',
  'rescoldo-4',
  'rescoldo-ultimo',
  'hambre',
  'hambre-golpe',
  'hambre-hielo',
  'hambre-ventisca',
  'hambre-almacen',
  'hambre-4',
  'hambre-cae',
  'semilla-brava',
  'carretilla',
  'espinas',
  'reina-anida',
  'reina-se-rehace',
  'reina-choca',
  'reina-cae',
  'ultima-reina-4',
  'ultima-reina',
  'ultima-reina-embiste',
  'ultima-reina-cae',
  'ultima-reina-cae-4',
  'mejoras-granja',
  'cuatro-jugadores',
  'taller-4',
  'brasas-48',
  'pueblo',
  'pueblo-lejos',
  'vela',
  'granero',
  'pueblo-en-pie',
  'partida',
  'botin',
  'cebollas',
  'cebolla-despierta',
  'percances',
  'canto-4',
  'arriero',
  'cabrero',
  'cabrero-4',
  'golosa',
  'sombreros',
  'rumbo-4',
  'ultimo-momento',
];
const ALL = Object.keys(SCENARIOS) as ScenarioName[];
const PLACES = Object.values(Biome);

const PLAYED = (process.env.CI ? ALL : ENOUGH).map((name, i) => [name, PLACES[i % PLACES.length]] as const);
/** Pages open at once. With 24, each one waits for the rest and none ends sooner; with 3, all of it takes 3 s more. */
const LANES = 6;

/** The late clips that each scenario asked for while they were not there. */
const missed = new Map<ScenarioName, readonly string[]>();

/** What went wrong. */
async function play(name: ScenarioName, place: BiomeId): Promise<string[]> {
  const dir = join(ROOT, '.verify/late', name);
  mkdirSync(dir, { recursive: true });
  const server = new ScenarioServer(await sharedClient());
  const shared = await sharedBrowser();
  try {
    const url = await server.listen();
    const page = await shared.tabs.newPage();
    const size = { width: 640, height: 360 };
    await page.setViewport({ ...size, deviceScaleFactor: 1 });
    // No biome comes by itself.
    const options = {
      scenario: name,
      steps: [],
      net: null,
      browser: 'chrome',
      size,
      biome: null,
      plain: true,
    } as const;
    const session = new Session(shared.browser, page, server, { ...options, steps: [] }, dir);
    Object.assign(session, { silent: true, music: false, paint: 'none' });
    await session.open(url, SCENARIOS[name], true);
    server.sail(place);
    await page.evaluate(() => {
      const { assets } = window.__ce!.view,
        real = { ...assets };
      const asked = new Set<string>();
      assets.clip = (one) => {
        asked.add(one);
        return real.clip(one);
      };
      Object.assign(window, { asked });
    });
    await session.advance(1500, FRAME);
    const asked = await page.evaluate(() => [...(window as unknown as { asked: Set<string> }).asked]);
    missed.set(
      name,
      asked.filter((clip) => LATE.has(clip)),
    );
    for (const pack of LATER) {
      // The real one, and not what `Session` put in its place.
      await page.evaluate((one) => {
        const later = window.__ce!.view.later as unknown as Later<string>;
        return (Object.getPrototypeOf(later) as typeof later).want.call(later, [one]);
      }, pack);
      await session.advance(FRAME * 2, FRAME);
    }
    await page.evaluate(async (id) => {
      const countries = window.__ce!.view.countries!;
      // What `Session` put in its place.
      Reflect.deleteProperty(countries, 'want');
      countries.breathe = () => Promise.resolve();
      countries.want(id);
      await countries.load();
    }, server.world.biome);
    await session.advance(1000, FRAME);
    return [...session.consoleErrors, ...server.errors.map(String)];
  } finally {
    await shared.close();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('without its drawings, and when they come late, the game goes on', () => {
  describe.concurrent.each(Array.from({ length: LANES }, (_, lane) => lane))('lane %i', (lane) => {
    const played = PLAYED.filter((_, i) => i % LANES === lane);
    it.for(played)('in %s', { concurrent: false }, async ([name, place], { expect }) => {
      expect(await play(name, place)).toEqual([]);
    });
  });

  it('and each pack was missed by somebody: a new one, or a new clip, needs a scenario of the short list', () => {
    const enough = new Set(ENOUGH.flatMap((name) => missed.get(name) ?? []));
    expect([...missed.values()].flat().filter((clip) => !enough.has(clip))).toEqual([]);
    // Nobody can miss those of a biome: until it is all here, there is a meadow.
    const packs = new Set([...enough].map((clip) => LATE.get(clip)));
    expect(LATER.filter((pack) => !packs.has(pack))).toEqual([]);
  });
});
