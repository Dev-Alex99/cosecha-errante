import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BiomeId } from '../../packages/shared/src/index.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { openBrowser, type OpenBrowser } from '../ver/browser.ts';
import { BIOMES, type Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { judge, type Verdict } from './budgets.ts';
import { installMeter, type Frame } from './page.ts';
import { PLAY_MS, measureFrames } from './run.ts';

const WORK = resolve(import.meta.dirname, '../../.verify/medir-biomas');
const FRAME_MS = 1000 / 60;
/** For a biome to arrive, and for the beast to walk into it. */
const PATIENCE = { arrives: 20_000, crosses: 60_000 };

/**
 * The desktop uses the same graphics card, and in one of these minutes it also takes a long frame from a game that stands
 * still. What the crossing itself takes is there every time.
 */
const TIMES = 2;

/** What one of them costs, or the way to the next one. */
export interface Stage {
  name: string;
  verdicts: Verdict[];
}

async function visit<T>(
  { browser, tabs }: OpenBrowser,
  biome: BiomeId,
  look: (
    stage: { session: Session; server: ScenarioServer; url: string } & Awaited<ReturnType<typeof open>>,
  ) => Promise<T>,
): Promise<T> {
  const options: Options = {
    scenario: 'estres',
    steps: [],
    net: null,
    browser: 'chrome',
    size: { width: 1920, height: 1080 },
    biome,
  };
  const server = new ScenarioServer(join(WORK, 'cliente'));
  const { page, cdp } = await open(tabs, options);
  try {
    const url = await server.listen();
    const session = new Session(browser, page, server, options, WORK);
    session.paint = 'all';
    session.music = false;
    await session.open(url, SCENARIOS.estres, false);
    const seen = await look({ session, server, url, page, cdp });
    const errors = [...session.consoleErrors, ...server.errors];
    if (errors.length > 0) throw new Error(`el juego falla mientras se mide: ${errors[0]}`);
    return seen;
  } finally {
    await page.close();
    server.close();
  }
}
async function open(tabs: OpenBrowser['tabs'], { size }: Options) {
  const page = await tabs.newPage();
  await page.setViewport({ ...size, deviceScaleFactor: 1 });
  const cdp = await page.createCDPSession();
  await page.evaluateOnNewDocument(installMeter);
  return { page, cdp };
}

/**
 * Every frame from the moment when the game says the next biome until the last of the one before is out of the screen:
 * its drawings arrive, they are painted, they go to the graphics card and both are drawn at once.
 */
const cross = (opened: OpenBrowser, from: BiomeId, to: BiomeId): Promise<Frame[]> =>
  visit(opened, from, async ({ session, server, page }) => {
    await page.mouse.down();
    await session.advance(PLAY_MS.before);
    // The first one waits for all that the graphics card had still to draw: it is not of this.
    await page.evaluate(() => window.__meter.start(true));
    await session.advance(FRAME_MS * 2);
    await page.evaluate(() => window.__meter.start(true));
    server.sail(to);
    const limit = performance.now() + PATIENCE.arrives;
    // Who brings it and who paints it follow the real clock.
    for (;;) {
      await session.advance(FRAME_MS);
      if (await page.evaluate((id) => window.__ce!.view.countries!.get(id) !== null, to)) break;
      if (performance.now() > limit) throw new Error('el bioma no llega');
      await sleep(FRAME_MS / 2);
    }
    const crosses = (): Promise<boolean> => page.evaluate(() => window.__ce!.view.scenery.crosses);
    await session.advance(FRAME_MS * 4);
    if (!(await crosses())) throw new Error('la bestia no pasa al otro bioma');
    for (let ms = 0; await crosses(); ms += 500) {
      if (ms > PATIENCE.crosses) throw new Error('el paso no termina');
      await session.advance(500);
    }
    return page.evaluate(() => window.__meter.stop());
  });

/** What it costs to draw each biome with the load of `estres`, and to go from each one to the next. */
export async function measureBiomes(): Promise<{ renderer: string; stages: Stage[] }> {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  const all = Object.entries(BIOMES);
  let opened: OpenBrowser | undefined,
    renderer = '';
  try {
    await buildClient(join(WORK, 'cliente'), { maps: false });
    opened = await openBrowser({ browser: 'chrome', size: { width: 1920, height: 1080 } }, join(WORK, 'perfil'));
    const stages: Stage[] = [];
    for (const [name, biome] of all)
      stages.push(
        await visit(opened, biome, async ({ session, url, page, cdp }) => {
          renderer = session.renderer;
          const how = { url, dist: join(WORK, 'cliente'), gpu: true, play: PLAY_MS };
          return { name, verdicts: judge((await measureFrames(page, cdp, session, how)).measures, false) };
        }),
      );
    for (const [i, [name, from]] of all.entries()) {
      const [next, to] = all[(i + 1) % all.length];
      const times: Frame[][] = [];
      for (let time = 0; time < TIMES; time++) times.push(await cross(opened, from, to));
      const longest = times.map((frames) => Math.max(...frames.map(({ image }) => image)));
      const crossing = {
        crossing: { value: Math.min(...longest), note: `cada vez: ${longest.map((ms) => ms.toFixed(1)).join(' y ')}` },
        draws: { value: Math.max(...times.flat().map(({ draws }) => draws)) },
      };
      stages.push({ name: `de ${name} a ${next}`, verdicts: judge(crossing, false) });
    }
    return { renderer, stages };
  } finally {
    await opened?.close().catch(() => {});
    rmSync(WORK, { recursive: true, force: true, maxRetries: 3 });
  }
}
