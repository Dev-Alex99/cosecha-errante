import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { ARENA_RX, ARENA_RY, EnemyKind, NESTS } from '../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from './ver/browser.ts';
import { Live, loaded } from './ver/live.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

// What only a browser knows of the interface: where each thing ends up, and what the player can get to.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    await use(live);
  },
});

/** What is in the menu: how far out of the window it is at the start and at the end of scrolling. */
const readMenu = () => {
  const menu = document.querySelector('#menu')!;
  const shown = [...menu.children].filter((one) => one.getClientRects().length > 0);
  const at = (end: number) => {
    menu.scrollTo(0, end);
    return shown.map((one) => one.getBoundingClientRect());
  };
  const [first, last] = [at(0)[0], at(menu.scrollHeight).at(-1)!];
  return {
    above: first.top < 0,
    below: last.bottom > innerHeight,
    aside: menu.scrollWidth > menu.clientWidth,
    scrolls: menu.scrollHeight > menu.clientHeight,
  };
};

const noticeOfMouse = (): boolean => document.querySelector('#needsMouse')!.checkVisibility();
/** As a browser with a mouse plugged in answers. Chrome only knows how to pretend that there is none. */
const plugMouse = (): void => {
  const ask = window.matchMedia.bind(window);
  window.matchMedia = (query) => ask(query === '(any-pointer: fine)' ? 'all' : query);
};

describe.concurrent('the screen', { timeout: 60_000 }, () => {
  it('all of the menu can be reached in any window', async ({ expect, live }) => {
    const { page } = live;
    const sizes = [
      [320, 320],
      [390, 844],
      [844, 390],
      [1280, 720],
      [1920, 1080],
    ];
    const seen = [];
    for (const [width, height] of sizes) {
      await page.setViewport({ width, height });
      seen.push(await page.evaluate(readMenu));
    }
    const whole = { above: false, below: false, aside: false };
    expect(seen).toMatchObject(sizes.map(() => whole));
    // Common windows show it at once.
    expect(seen.map(({ scrolls }) => scrolls)).toEqual([true, false, true, false, false]);
  });

  it('whoever only has a touch screen is told what is missing, and whoever also has a mouse is not', async ({
    expect,
    live: { page },
  }) => {
    expect(await page.evaluate(noticeOfMouse)).toBe(false);
    await page.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true });
    await page.reload();
    await loaded(page);
    expect(await page.evaluate(noticeOfMouse)).toBe(true);
    await page.evaluateOnNewDocument(plugMouse);
    await page.reload();
    await loaded(page);
    expect(await page.evaluate(noticeOfMouse)).toBe(false);
  });

  it('the frames per second are only for whoever asks', async ({ expect, live, onTestFinished }) => {
    const readStats = (page: Page): Promise<string> => page.$eval('#stats', (el) => el.textContent);
    const other = await opened.browser.createBrowserContext();
    onTestFinished(() => other.close());
    const asked = await unwatched(await other.newPage());
    await asked.goto(new URL('/?fps', live.page.url()).href);
    await expect.poll(() => readStats(asked)).toMatch(/^\d+ fps$/);
    // It has been open for longer than the one that already shows them.
    expect(await readStats(live.page)).toBe('');
  });

  it.for([
    [1280, 720],
    [1920, 1080],
  ])(
    'at %ix%i the interface leaves the nests free, and shows what gets behind',
    async ([width, height], { expect, live }) => {
      await live.page.setViewport({ width, height });
      const { world } = await live.play(0);
      /** The parts of the interface with something behind, once the page has these enemies. */
      const veiled = async (spots: { x: number; y: number }[]): Promise<string[]> => {
        world.enemies = [];
        for (const { x, y } of spots) world.spawnEnemy(EnemyKind.Nest, x, y);
        const { tick } = world;
        await expect.poll(live.tick).toBeGreaterThan(tick + 10);
        return live.page.$$eval('.veiled', (all) =>
          all.map((one) => `${one.id} ${Number(getComputedStyle(one).opacity) < 0.5}`),
        );
      };
      const ring = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * 2 * Math.PI;
        return { x: Math.cos(a) * ARENA_RX * NESTS.ring, y: Math.sin(a) * ARENA_RY * NESTS.ring };
      });
      expect(await veiled(ring)).toEqual([]);
      // From the other side of the shell the camera leaves the nearest corner of the screen over it.
      Object.assign(world.players.get(0)!.mover, { x: -120, y: -130 });
      await expect.poll(() => veiled([{ x: 195, y: 128 }])).toEqual(['slots true']);
    },
  );
});
