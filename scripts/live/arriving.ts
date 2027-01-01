import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { CUTS } from '../../packages/client/src/entrance/script.ts';
import type { Scenery } from '../../packages/client/src/render/scenery.ts';
import { Biome, Leg, Phase, STOP, Stage, World, savedOf } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { PATIENCE, arrives, come, goesOn, jumps, takesItsTime } from '../ver/scene.ts';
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

/** Part of its way down that the camera moves in a second, at most: halfway through the 1.4 s that it takes. */
const FASTEST = 1.875 / 1.4;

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

interface Shown {
  b: { players: readonly unknown[] };
  plots: readonly { stage: number }[];
}
/** From then on, whatever is drawn on the shell is known. */
async function garden(page: Page): Promise<void> {
  await page.waitForFunction(() => (window.__ce!.view as unknown as { yard: object | null }).yard);
  await page.evaluate(() => {
    const { cast } = window.__ce!.view as unknown as { cast: { draw: (f: Shown | null) => void } };
    const draw = cast.draw.bind(cast);
    cast.draw = (f) => {
      Object.assign(window, { shown: f });
      draw(f);
    };
  });
}
/** What was drawn there in the next frame: whether there are plants, how lit the lanterns are and how many people. */
const grows = (page: Page) =>
  page.evaluate(async (sprouted) => {
    for (let frames = 0; frames < 2; frames++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const { shown } = window as unknown as { shown: Shown | null },
      { lanterns } = window.__ce!.view as unknown as { lanterns: { kept: number } };
    const many = shown?.plots.filter(({ stage }) => stage >= sprouted).length ?? 0;
    return {
      // One of them waits for somebody to water it.
      plants: many > 10 ? 'all' : many === 0 ? 'none' : 'some',
      lit: lanterns.kept,
      players: shown?.b.players.length ?? 0,
    };
  }, Stage.Growing);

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

  it('from the menu to the room, and from it to the game, nothing jumps, nothing is left of the root and the beast asks for nothing', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await live.forget();
    await page.click('#solo');
    await page.waitForSelector('#lobby.carved');
    // The menu has gone back to the beast, and the room has grown.
    expect(await page.$$('#roots canvas')).toEqual([]);
    await page.waitForFunction(() => !document.querySelector('.leaving'));
    await page.evaluate(() => {
      const view = window.__ce!.view as unknown as { scale: number; travels: boolean; scene: { time: number } };
      const seen = {
        way: [{ time: view.scene.time, scale: view.scale }],
        left: 0,
        goes: false,
        over: false,
        large: 0,
        asked: '',
      };
      Object.assign(window, { seen });
      const look = (): void => {
        seen.way.push({ time: view.scene.time, scale: view.scale });
        seen.over ||= seen.goes && !view.travels;
        seen.goes ||= view.travels;
        seen.left = Math.max(seen.left, document.querySelectorAll('.leaving canvas').length);
        const isLarge = document.querySelector('#banner.show > span') !== null;
        if (isLarge) seen.large++;
        if (document.querySelector('#lesson.on')) seen.asked ||= `${view.travels} ${isLarge}`;
        requestAnimationFrame(look);
      };
      look();
    });
    await page.click('#go');
    // By its own clock: on a slow machine the game goes on for longer than the camera has moved.
    await page.waitForFunction(() => (window as unknown as { seen: { over: boolean } }).seen.over);
    const { way, left } = await page.evaluate(
      () => (window as unknown as { seen: { way: { time: number; scale: number }[]; left: number } }).seen,
    );
    const [whole, near] = [way[0].scale, way.at(-1)!.scale];
    expect(near).toBeGreaterThan(whole * 1.1);
    // From one frame to the next, no more of its way than what the time in between gives for, and nothing back.
    const jumps = way.slice(1).flatMap(({ time, scale }, i) => {
      const seconds = time - way[i].time,
        part = Math.log(scale / way[i].scale) / Math.log(near / whole);
      return part < -1e-9 || part > seconds * FASTEST + 1e-9 ? [`${part} in ${seconds} s`] : [];
    });
    expect(jumps).toEqual([]);
    expect(left).toBeGreaterThan(0);
    await page.waitForFunction(() => !document.querySelector('.leaving'));
    // The first thing it asks for waits until the camera is there and the name of the land has gone.
    const asks = () =>
      page.evaluate(() => {
        const { large, asked } = (window as unknown as { seen: { large: number; asked: string } }).seen;
        return { asked, large: large > 0 };
      });
    await expect.poll(asks, { timeout: 15_000 }).toEqual({ asked: 'false false', large: true });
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

  it('the garden of the menu is seen in it and in the room, and gives way to the game', async ({ expect, live }) => {
    const { page } = live;
    await garden(page);
    // Somebody looks after it, by themselves, with the lanterns lit.
    await expect.poll(() => grows(page)).toEqual({ plants: 'all', lit: 1, players: 1 });
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    // They had been there all the time: nobody climbs onto the beast.
    const climbs = await page.evaluate(() => {
      const { players } = (window.__ce!.view as unknown as { cast: { players: { newcomers: { since: number[] } } } })
        .cast;
      return Number.isFinite(players.newcomers.since[0]);
    });
    expect(climbs).toBe(false);
    expect(await grows(page)).toEqual({ plants: 'all', lit: 1, players: 1 });
    await page.click('#go');
    await page.waitForFunction((playing) => window.__ce!.game?.latest?.phase === playing, {}, Phase.Playing);
    await expect.poll(() => grows(page), { timeout: 15_000 }).toEqual({ plants: 'none', lit: 0, players: 1 });
  });

  it('the scene that opens the game has its own garden until the sun rises on that of the menu', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await takesItsTime(page);
    await come(page);
    await arrives(page);
    await garden(page);
    await jumps(page, 1);
    expect(await grows(page)).toEqual({ plants: 'none', lit: 0, players: 0 });
    // There, where it has stopped, nothing has had time to come up.
    await jumps(page, CUTS.ends - 0.1);
    expect(await grows(page)).toEqual({ plants: 'none', lit: 1, players: 1 });
    await goesOn(page);
    await expect.poll(() => grows(page), PATIENCE).toEqual({ plants: 'all', lit: 1, players: 1 });
  });
});
