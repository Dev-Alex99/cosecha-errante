import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { HTTPRequest } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { PACKS, type PackName } from '../packages/client/src/art/drawing.ts';
import { EnemyKind } from '../packages/shared/src/index.ts';
import type { OpenBrowser } from './ver/browser.ts';
import { Live } from './ver/live.ts';
import { parseOptions } from './ver/options.ts';
import type { Drawable } from './ver/page.ts';
import { ver } from './ver/run.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

/** The drawings that arrive once the game has started, over a network that does not bring them as it should. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const [, ...LATER] = PACKS;
const PICTURE = /\/(\w+)-[^/]*\.webp$/;

interface Road {
  live: Live;
  /** The pictures that the page has asked for, in order. */
  asked: PackName[];
  /** What happens with the next one that it asks for. Without it, it goes on as usual. */
  meet: (what: (name: PackName, request: HTTPRequest) => void) => void;
  /** Whether that enemy is seen with its drawing, or still as a plain shape. */
  drawn: (clip: string) => Promise<boolean>;
}

const it = test.extend<{ road: Road }>({
  road: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    const { page } = live;
    const asked: PackName[] = [];
    let handle = (_: PackName, request: HTTPRequest): void => void request.continue();
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const name = PICTURE.exec(request.url())?.[1] as PackName | undefined;
      if (!name || !PACKS.includes(name)) {
        void request.continue();
        return;
      }
      asked.push(name);
      handle(name, request);
    });
    await use({
      live,
      asked,
      meet: (what) => (handle = what),
      drawn: (clip) => page.evaluate((name) => window.__ce!.view.assets.clip(name).timeline.ends.length > 1, clip),
    });
  },
});

/** One that is seen all the time in each pack. */
const SEEN: Readonly<Record<(typeof LATER)[number], string>> = {
  day: 'tick.walk',
  awakened: 'awakened-corn.walk',
  night: 'wasp.fly',
};

it('are not there with --sin-partes, and nothing else changes', async ({ expect }) => {
  const acceptSoftware = Boolean(process.env.CI);
  const out = (name: string): string => resolve(import.meta.dirname, '../.verify/packs-test', name);
  const [plain, drawn] = [['--sin-partes'], []].map(async (flags, i) => {
    const options = parseOptions(['enemigos', '--tam', '640x360', '--pasos', 'esperar:100', ...flags]);
    const { dir } = await ver(options, { dist, open: sharedBrowser, out: out(String(i)), acceptSoftware });
    return ['01.png', 'estado.json'].map((file) => readFileSync(join(dir, file)));
  });
  const [[plainPicture, plainState], [picture, state]] = await Promise.all([plain, drawn]);
  expect(plainPicture.equals(picture)).toBe(false);
  expect(JSON.parse(plainState.toString()).enemigos).toEqual(JSON.parse(state.toString()).enemigos);
  rmSync(out(''), { recursive: true, force: true });
});

describe.concurrent('the drawings that arrive later', { timeout: 60_000 }, () => {
  it('are asked for when the game starts, and nobody waits for one that never comes', async ({ expect, road }) => {
    const { live, asked, meet, drawn } = road;
    const errors: unknown[] = [];
    live.page.on('pageerror', (error) => errors.push(error));
    // Neither yes nor no.
    meet(() => {});
    expect(await live.page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name))).toEqual(
      expect.not.arrayContaining([expect.stringMatching(/\/(day|awakened|night)-[^/]*\.webp$/)]),
    );
    const { world } = await live.play(0);
    const { tick } = world;
    for (const kind of [EnemyKind.Tick, EnemyKind.Corn, EnemyKind.Wasp]) world.spawnEnemy(kind, 90, 40);
    await expect.poll(live.tick).toBeGreaterThan(tick + 30);
    expect(asked).toEqual(['day']);
    expect(await Promise.all(Object.values(SEEN).map(drawn))).toEqual([false, false, false]);
    expect(errors).toEqual([]);
  });

  it('take the place of the plain shapes in the middle of the game, one pack after another', async ({
    expect,
    road,
  }) => {
    const { live, asked, meet, drawn } = road;
    const waiting: HTTPRequest[] = [];
    meet((_, request) => void waiting.push(request));
    const { world } = await live.play(0);
    for (const [i, name] of LATER.entries()) {
      await expect.poll(() => waiting.length).toBe(i + 1);
      const { tick } = world;
      await expect.poll(live.tick).toBeGreaterThan(tick);
      expect(await drawn(SEEN[name])).toBe(false);
      void waiting[i].continue();
      await expect.poll(() => drawn(SEEN[name])).toBe(true);
    }
    expect(asked).toEqual(LATER);

    // From here on everything is seen as it was drawn, and nothing of it depends on its place in the atlas: see `crisp`.
    for (const kind of [EnemyKind.Tick, EnemyKind.Corn, EnemyKind.Wasp]) world.spawnEnemy(kind, 90, 40);
    const looked = () =>
      live.page.evaluate(
        (names) => {
          const { app, assets } = window.__ce!.view;
          const sources = names.map((name) => assets.clip(name).layers.body!.find((frame) => frame)!.texture.source);
          const seen = sources.map(() => 0),
            blurred: string[] = [];
          const look = ({ texture, roundPixels, children }: Drawable): void => {
            const pack = sources.findIndex((source) => source === texture?.source);
            if (pack >= 0) seen[pack]++;
            if (pack >= 0 && !roundPixels) blurred.push(names[pack]);
            children.forEach(look);
          };
          look(app.stage);
          return { everyPack: seen.every((count) => count > 0), blurred };
        },
        ['land.lit', ...Object.values(SEEN)],
      );
    await expect.poll(looked).toEqual({ everyPack: true, blurred: [] });
  });

  it('are asked for again if they fail, after the rest', async ({ expect, road }) => {
    const { live, asked, meet, drawn } = road;
    let failed = false;
    meet((name, request) => {
      if (name === 'day' && !failed) {
        failed = true;
        void request.respond({ status: 503 });
      } else void request.continue();
    });
    await live.play(0);
    await expect.poll(() => drawn(SEEN.night)).toBe(true);
    expect(await drawn(SEEN.day)).toBe(false);
    await expect.poll(() => drawn(SEEN.day)).toBe(true);
    expect(asked).toEqual([...LATER, 'day']);
  });
});
