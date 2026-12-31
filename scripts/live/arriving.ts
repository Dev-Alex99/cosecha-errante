import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Scenery } from '../../packages/client/src/render/scenery.ts';
import { Biome, Leg, STOP, World, savedOf } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded, setsOff } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// From the menu, where the beast is in the forest, to a game that has been somewhere else for a while.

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

/** Where the beast is, and how many times it has been said that it gets to another land since `listen`. */
const land = (page: Page) =>
  page.evaluate(() => {
    const { scenery } = window.__ce!.view as unknown as { scenery: Scenery };
    return { land: scenery.lands!.crossing.behind, hidden: scenery.dark > 0, crosses: scenery.crosses };
  });
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: number }).said);

/** With the forest already behind the menu. From then on, whatever is announced is counted. */
async function listen(page: Page): Promise<void> {
  await page.waitForFunction(
    (forest) => (window.__ce!.view as unknown as { scenery: Scenery }).scenery.lands?.crossing.behind === forest,
    {},
    Biome.Forest,
  );
  await page.evaluate(() => {
    const { outing } = window.__ce!.view as unknown as { outing: { start: (whole?: boolean) => void } };
    const start = outing.start.bind(outing);
    Object.assign(window, { said: 0 });
    outing.start = (whole) => {
      (window as unknown as { said: number }).said++;
      start(whole);
    };
  });
}

describe.concurrent('entering a journey that is under way', { timeout: 60_000 }, () => {
  it.for([
    [1, Biome.Volcano],
    [2, Biome.Ice],
  ] as const)(
    'a room in stretch %i is in its land, and nothing says that it has just got there',
    async (at, { expect, live }) => {
      const [stretch, biome] = at;
      const { page } = live;
      const code = await live.friendsRoom();
      const { world } = live.manager.rooms.get(code)!.host;
      world.setRoute(biome);
      world.start();
      Object.assign(world, { stretch });
      await listen(page);
      await page.type('#code', code);
      await page.click('#join');
      await page.waitForSelector('#menu[hidden]');
      await expect.poll(() => land(page), { timeout: 20_000 }).toEqual({ land: biome, hidden: false, crosses: false });
      expect(await said(page)).toBe(0);
    },
  );

  it.for([1, 2])('alone, before stretch %i, it is at the village', async (stretch, { expect, live: { page } }) => {
    const world = new World(5);
    world.addPlayer(0);
    world.start();
    Object.assign(world, { leg: Leg.Village, clock: STOP.arrives, stretch: stretch - 1 });
    await page.evaluate((text) => localStorage.setItem('ce:village', text), JSON.stringify(savedOf(world)));
    await page.reload();
    await loaded(page);
    await listen(page);
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    expect(await page.$eval('#lobbyTitle', (el) => el.textContent)).toBe('Tu viaje te espera');
    await setsOff(page);
    await page.waitForFunction(() => window.__ce!.game!.latest!.tick > 20);
    expect(await land(page)).toEqual({ land: Biome.Forest, hidden: false, crosses: false });
    expect(await said(page)).toBe(0);
  });
});
