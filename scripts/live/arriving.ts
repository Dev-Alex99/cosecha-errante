import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Scenery } from '../../packages/client/src/render/scenery.ts';
import { Biome, Leg, STOP, World, savedOf } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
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

  it('the page opens in the dark, from the first frame', async ({ expect, live: { page } }) => {
    await page.evaluateOnNewDocument(() => {
      const look = (): void => {
        const now = document.querySelector<HTMLElement>('#stage canvas')?.style.opacity;
        if (now) Object.assign(window, { first: now });
        else requestAnimationFrame(look);
      };
      look();
    });
    await page.reload();
    await loaded(page);
    const first = () => page.evaluate(() => (window as unknown as { first?: string }).first);
    await expect.poll(first).toBe('0');
    // And then it is seen, whatever has arrived.
    await expect.poll(() => page.$eval('#stage canvas', (el) => (el as HTMLElement).style.opacity)).toBe('1');
  });

  it('the land reaches all the edges of the screen, however much it shakes', async ({ expect, live: { page } }) => {
    await listen(page);
    const bare = await page.evaluate(async () => {
      const { scenery, scene, sight } = window.__ce!.view as unknown as {
        scenery: { lands: { terrain: { screen: Float32Array } } };
        scene: { fx: { shake: number } };
        sight: { x: number; y: number; scale: number };
      };
      const seen: string[] = [];
      for (let i = 0; i < 40; i++) {
        scene.fx.shake = 12;
        await new Promise(requestAnimationFrame);
        const [x, y, width, height] = scenery.lands.terrain.screen;
        const [right, bottom] = [sight.x + innerWidth / sight.scale, sight.y + innerHeight / sight.scale];
        if (x > sight.x || y > sight.y || x + width < right || y + height < bottom)
          seen.push(`${x} ${sight.x} ${y} ${sight.y}`);
      }
      return seen;
    });
    expect(bare).toEqual([]);
  });

  it('from the menu to the room, and from it to the game, nothing jumps and nothing is left of the root', async ({
    expect,
    live: { page },
  }) => {
    await page.click('#solo');
    await page.waitForSelector('#lobby.carved');
    // The menu has gone back to the beast, and the room has grown.
    expect(await page.$$('#roots canvas')).toEqual([]);
    await page.waitForFunction(() => !document.querySelector('.leaving'));
    await page.evaluate(() => {
      const view = window.__ce!.view as unknown as { scale: number };
      const seen = { scales: [view.scale], left: 0 };
      Object.assign(window, { seen });
      const look = (): void => {
        seen.scales.push(view.scale);
        seen.left = Math.max(seen.left, document.querySelectorAll('.leaving canvas').length);
        requestAnimationFrame(look);
      };
      look();
    });
    const seen = () => page.evaluate(() => (window as unknown as { seen: { scales: number[]; left: number } }).seen);
    const { scales: before } = await seen();
    const whole = before[0];
    await page.click('#go');
    await page.waitForFunction(() => window.__ce!.game!.latest!.tick > 70);
    const { scales, left } = await seen();
    const near = scales.at(-1)!;
    expect(near).toBeGreaterThan(whole);
    // Slow as the machine may be, it is seen on its way, and it never goes back.
    expect(scales.filter((one) => one > whole * 1.05 && one < near * 0.95).length).toBeGreaterThan(2);
    expect(scales).toEqual(scales.toSorted((a, b) => a - b));
    expect(left).toBeGreaterThan(0);
    expect(await page.$$('.leaving')).toEqual([]);
  });

  it.for([
    ['quietly, for whoever asks for calm', true],
    ['faster, because they are waiting', false],
  ] as const)('whoever comes into a game goes down to it %s', async ([, calm], { expect, live }) => {
    const { page } = live;
    const code = await live.friendsRoom();
    live.manager.rooms.get(code)!.host.world.start();
    if (calm) {
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await page.reload();
      await loaded(page);
    }
    await listen(page);
    await page.evaluate(() => {
      const view = window.__ce!.view as unknown as { travels: boolean; scale: number; scene: { time: number } };
      const seen: { time: number; scale: number }[] = [];
      Object.assign(window, { seen });
      const look = (): void => {
        if (view.travels) seen.push({ time: view.scene.time, scale: view.scale });
        requestAnimationFrame(look);
      };
      look();
    });
    await page.type('#code', code);
    await page.click('#join');
    const travels = () => page.evaluate(() => (window.__ce!.view as unknown as { travels: boolean }).travels);
    await page.waitForFunction(() => (window as unknown as { seen: unknown[] }).seen.length > 0);
    await expect.poll(travels).toBe(false);
    const seen = await page.evaluate(() => (window as unknown as { seen: { time: number; scale: number }[] }).seen);
    expect(seen.at(-1)!.time - seen[0].time).toBeLessThan(0.75);
    // Only from one place to the other, or by all those in between.
    const scales = new Set(seen.map(({ scale }) => scale)).size;
    if (calm) expect(scales).toBeLessThanOrEqual(2);
    else expect(scales).toBeGreaterThan(3);
  });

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
    await page.click('#go');
    await page.waitForFunction(() => window.__ce!.game!.latest!.tick > 20);
    expect(await land(page)).toEqual({ land: Biome.Forest, hidden: false, crosses: false });
    expect(await said(page)).toBe(0);
  });
});
