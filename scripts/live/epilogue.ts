import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import type { View } from '../../packages/client/src/render/view.ts';
import {
  BEAST,
  Biome,
  Building,
  EnemyKind,
  Leg,
  NIGHT_TICKS,
  Phase,
  STRETCHES,
  type World,
} from '../../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from '../ver/browser.ts';
import { Live, loaded, tickOf } from '../ver/live.ts';
import { pressAt } from '../ver/presses.ts';
import { PATIENCE } from '../ver/scene.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/**
 * How a journey ends, before the tree that tells it. What is there without it is in ending.ts.
 *
 * On a slow machine some seconds may go by between a line and the next one. So the scene stays where each test says, and
 * what has to be pressed at once is pressed by the page itself.
 */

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
    await use(live);
  },
});

declare global {
  interface Window {
    last: {
      /** When it began. */
      since: number;
      /** The second of it where it stops. */
      until: number;
      /** What the page does in the same instant in which it begins. */
      atOnce: (() => void) | null;
      /** For each click that the page has got, whether the tree was already complete after it. */
      clicks: boolean[];
      /** Those that have got to the button that starts again. */
      chosen: number;
    };
  }
}

/** A room with that many more people, far enough for what tells the end to have come. The scene starts stopped. */
async function far(live: Live, others: number): Promise<World> {
  const { world } = await live.play(others);
  Object.assign(world, { route: Biome.Ice, biome: Biome.Ice, distance: BEAST.journey * 0.6 });
  await holds(live.page);
  return world;
}
/** Once what tells the end has come, its scene is going to start stopped. */
async function holds(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const { epilogue, assets } = window.__ce!.view as unknown as View;
    return epilogue && assets.clip('sleeper.ice').layers.body && assets.clip('colossus.shell').layers.body;
  }, PATIENCE);
  await page.evaluate(() => {
    const view = window.__ce!.view as unknown as View,
      { tellLast } = view.epilogue!,
      last = (window.last = { since: 0, until: 1.2, atOnce: null, clicks: [], chosen: 0 } as Window['last']);
    view.epilogue = {
      tellLast(...what) {
        const scene = tellLast(...what);
        last.since = performance.now();
        last.atOnce?.();
        (function holds(): void {
          if (!scene || !document.querySelector('#epilogue')) return;
          scene.time = Math.min(scene.time, last.until);
          requestAnimationFrame(holds);
        })();
        return scene;
      },
    };
    const isReady = (): boolean => document.querySelector('#lobby')!.matches('.ready, .calm');
    addEventListener('click', () => void setTimeout(() => last.clicks.push(isReady())), true);
    // What is swallowed does not get here.
    addEventListener('click', (e) => {
      if ((e.target as Element).closest('#go')) last.chosen++;
    });
  });
}
/** The last dawn is about to come. */
function win(world: World): void {
  Object.assign(world, { stretch: STRETCHES - 1, leg: Leg.Return, distance: BEAST.journey });
  Object.assign(world, { night: true, clock: NIGHT_TICKS - 2 });
}
const lose = (world: World): void => world.hurtBeast(9999, EnemyKind.Tick);

const read = (page: Page) =>
  page.evaluate(() => {
    const view = window.__ce!.view as unknown as View,
      box = document.querySelector('#lobby')!;
    return {
      film: view['film'] !== null,
      curtain: box.querySelector('#epilogue:not([inert])') !== null,
      tree: box.classList.contains('told'),
      hud: getComputedStyle(document.querySelector('#hud')!).visibility,
      kept: ['entrance', 'vistas'].some((name) => view['sources'].has(name as 'entrance')),
      look: view.look !== null,
    };
  });
const TELLS = { film: true, curtain: true, tree: false, hud: 'hidden', kept: true, look: false },
  TREE = { film: false, curtain: false, tree: true, hud: 'hidden', kept: false, look: false };
const told = (page: Page): Promise<unknown> => page.waitForSelector('#epilogue', PATIENCE);
/** Whoever was still fighting has had time to see it. */
const settled = (page: Page): Promise<unknown> =>
  page.waitForFunction(() => performance.now() > window.last.since + 750, PATIENCE);
/** It goes on by itself to its end. Returns all that is read until the tree comes, in order. */
const words = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        window.last.until = Infinity;
        const seen: string[] = [],
          box = document.querySelector('#lobby')!;
        (function look(): void {
          const now = box.querySelector('#epilogue [role="status"]')?.textContent ?? '';
          if (now && now !== seen.at(-1)) seen.push(now);
          if (box.classList.contains('told')) resolve(seen);
          else requestAnimationFrame(look);
        })();
      }),
  );

describe.concurrent('how a journey ends', { timeout: 60_000 }, () => {
  it('lost, it is seen whole and then the tree, and nothing of it stays', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 1);
    lose(world);
    await told(page);
    await expect.poll(() => read(page)).toEqual(TELLS);
    const film = await page.evaluateHandle(() => (window.__ce!.view as unknown as View)['film']!);
    expect(await words(page)).toEqual(['Se quedó por el camino.']);
    await expect.poll(() => read(page)).toEqual(TREE);
    expect(await film.evaluate((root) => root.destroyed)).toBe(true);
    await expect.poll(() => page.$('#epilogue')).toBeNull();
    await live.playAgain();
    const { tick } = world;
    await expect.poll(live.tick).not.toBe(tick);
  });

  it('won, after the last dawn and with what the village has', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    world.village = { v: 1, relics: [], works: { [Building.Granary]: { level: 2, given: [], relic: false } } };
    // The beast of the game goes on walking under the scene, and there nobody sees it. Once it is over, it is heard again.
    const steps = await page.evaluateHandle(() => {
      const all: number[] = [],
        player = window.__ce!.sound!.player,
        play = player.play.bind(player);
      player.play = (...cue) => {
        if (cue[0] === 'beastStep' && document.querySelector('#epilogue:not([inert])')) all.push(performance.now());
        play(...cue);
      };
      return all;
    });
    win(world);
    await told(page);
    expect(world.phase).toBe(Phase.Won);
    expect(await words(page)).toEqual(['Las colinas no nacen.', 'Llegan.']);
    await expect.poll(() => read(page)).toEqual(TREE);
    expect(await steps.jsonValue()).toEqual([]);
    expect(await page.$eval('#lobby', (el) => el.classList.contains('won'))).toBe(true);
  });

  it('a key skips it, but not one of whoever was still fighting, and it chooses nothing', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    await page.evaluate(() => {
      window.last.atOnce = () => {
        const how = { code: 'Space', key: ' ', bubbles: true, cancelable: true };
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', how));
      };
    });
    // They were walking when it happened, and go on.
    await page.keyboard.down('KeyD');
    lose(world);
    await told(page);
    await settled(page);
    for (let i = 0; i < 5; i++) await page.keyboard.down('KeyD');
    await expect.poll(() => read(page)).toEqual(TELLS);
    await page.keyboard.up('KeyD');
    await page.keyboard.press('Space');
    await expect.poll(() => read(page)).toEqual(TREE);
    expect(await page.evaluate(() => window.last.chosen)).toBe(0);
    expect(world.phase).toBe(Phase.Lost);
  });

  it.for(['mouse', 'finger'] as const)(
    'a press with the %s skips it, and two in a row leave the tree growing',
    async (by, { expect, live }) => {
      await live.open();
      const { page } = live;
      const world = await far(live, 0);
      await page.mouse.move(400, 300);
      await page.mouse.down();
      lose(world);
      await told(page);
      await settled(page);
      // The shot that was being held down when it began.
      await page.mouse.up();
      const clicks = () => page.evaluate(() => window.last.clicks);
      await expect.poll(clicks).toEqual([false]);
      await expect.poll(() => read(page)).toEqual(TELLS);
      await pressAt(page, by, 400, 300, 2);
      await expect.poll(clicks).toEqual([false, false, false]);
      await expect.poll(() => read(page)).toEqual(TREE);
      expect(world.phase).toBe(Phase.Lost);
    },
  );

  it('two fingers at once skip it, from which the browser makes no click', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    lose(await far(live, 0));
    await told(page);
    await settled(page);
    await page.touchscreen.touchStart(300, 300);
    await expect.poll(() => read(page)).toEqual(TELLS);
    await page.touchscreen.touchStart(600, 300);
    await expect.poll(() => read(page)).toEqual(TREE);
  });

  it('the key of the sound mutes it, and does not skip it', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    lose(await far(live, 0));
    await told(page);
    await settled(page);
    const isMuted = () => page.evaluate(() => window.__ce!.sound!.player['muted']);
    await page.keyboard.press('m');
    expect(await isMuted()).toBe(true);
    await page.keyboard.press('m');
    expect(await isMuted()).toBe(false);
    await expect.poll(() => read(page)).toEqual(TELLS);
  });

  it('what sounds in it stops when it is skipped', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    await page.waitForFunction(() => window.__ce!.sound?.library['apart'].has('hill'), PATIENCE);
    // Before all those that are needed until then.
    await page.evaluate(() => window.__ce!.sound!.library.bringNow('hill'));
    await page.waitForFunction(() => window.__ce!.sound?.library.buffers.has('hill'), PATIENCE);
    await page.evaluate(() => (window.last.until = Infinity));
    lose(world);
    await told(page);
    // All of it in one go: each one lasts for a moment.
    const heard = await page.waitForFunction(() => {
      const { voices, ctx } = window.__ce!.sound!.player as unknown as {
        voices: { sounding: { name: string; until: number }[] };
        ctx: AudioContext;
      };
      const names = (): string[] =>
        voices.sounding.flatMap(({ name, until }) => (name.startsWith('hill') && until > ctx.currentTime ? name : []));
      if (performance.now() < window.last.since + 750 || names().length === 0) return null;
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }),
      );
      return { left: names() };
    }, PATIENCE);
    expect(await heard.jsonValue()).toEqual({ left: [] });
    await expect.poll(() => read(page)).toEqual(TREE);
  });

  it.for(['its first frame', 'one in the middle'] as const)(
    'if %s fails, the tree comes at once, and only once',
    async (which, { expect, live }) => {
      const first = which === 'its first frame';
      // Without movement, the first one is already of the scene, and not of the heart.
      await live.open(async (page) => {
        if (first) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      });
      const { page } = live;
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      const world = await far(live, 0);
      await page.evaluate(() => {
        const view = window.__ce!.view as unknown as View,
          show = view.show.bind(view);
        view.show = (film) => {
          if (film) throw new Error('broken on purpose');
          show(film);
        };
      });
      lose(world);
      await expect.poll(() => read(page), PATIENCE).toEqual(TREE);
      expect(errors.join()).toContain('broken on purpose');
      expect(await page.$$eval('#tale .story', (all) => all.length)).toBe(1);
    },
  );

  it('with the tab hidden there is only the tree, and its drawings are let go', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    await page.evaluate(() => {
      window.last.since = -1;
      Object.defineProperty(document, 'hidden', { get: () => true });
    });
    lose(world);
    await expect.poll(() => read(page), PATIENCE).toEqual(TREE);
    expect(await page.evaluate(() => window.last.since)).toBe(-1);
  });

  it('whoever reloads in the last stretch finds on the hill what the village has', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    world.village = { v: 1, relics: [], works: { [Building.Granary]: { level: 2, given: [], relic: false } } };
    world.stretch = STRETCHES - 1;
    await page.reload();
    await loaded(page);
    await expect.poll(live.tick, PATIENCE).toBeGreaterThan(0);
    await holds(page);
    await page.evaluate(() => (window.last.until = 6));
    win(world);
    await told(page);
    const built = () =>
      page.evaluate(() => {
        const view = window.__ce!.view as unknown as View,
          village = view['sources'].get('village');
        const count = (one: {
          children: readonly unknown[];
          texture?: { source: unknown };
          visible: boolean;
        }): number =>
          (one.visible && village && one.texture?.source === village ? 1 : 0) +
          one.children.reduce<number>((sum, child) => sum + count(child as typeof one), 0);
        const film = view['film'];
        return film ? count(film) : 0;
      });
    // The granary, and those who live there.
    await expect.poll(built, PATIENCE).toBe(3);
  });

  it('its button skips it too, for whoever presses it without a pointer', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0);
    const press = (): void => document.querySelector<HTMLElement>('#epilogue button')!.click();
    await page.evaluate(() => {
      window.last.atOnce = () => document.querySelector<HTMLElement>('#epilogue button')!.click();
    });
    lose(world);
    await told(page);
    await settled(page);
    await expect.poll(() => read(page)).toEqual(TELLS);
    await page.evaluate(press);
    await expect.poll(() => read(page)).toEqual(TREE);
  });

  it('whoever reloads goes straight to the tree', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    lose(await far(live, 1));
    await told(page);
    await page.evaluateOnNewDocument(() => {
      new MutationObserver(() => {
        if (document.querySelector('#epilogue')) document.documentElement.dataset['filmed'] = '';
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    await loaded(page);
    await page.waitForSelector('#lobby.told[open]', PATIENCE);
    expect(await page.$('html[data-filmed]')).toBeNull();
    expect((await read(page)).film).toBe(false);
  });

  it('each one skips their own, and the others go on looking', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await far(live, 0),
      [code] = live.manager.rooms.keys();
    const context = await opened.browser.createBrowserContext();
    try {
      const other = await unwatched(await context.newPage());
      await other.goto(`${new URL(page.url()).origin}/?sala=${code}`);
      await loaded(other);
      await other.click('#join');
      await expect.poll(() => tickOf(other), PATIENCE).toBeGreaterThan(0);
      await holds(other);
      lose(world);
      for (const one of [page, other]) {
        await told(one);
        await settled(one);
      }
      await page.keyboard.press('Space');
      await expect.poll(() => read(page), PATIENCE).toEqual(TREE);
      await expect.poll(() => read(other), PATIENCE).toEqual(TELLS);
      await other.keyboard.press('Space');
      await expect.poll(() => read(other), PATIENCE).toEqual(TREE);
    } finally {
      await context.close();
    }
  });

  it.for(['lost', 'won'] as const)(
    'whoever comes back once it is %s goes straight to the tree',
    async (how, { expect, live }) => {
      await live.open();
      const { page } = live;
      const world = await far(live, 1);
      await page.evaluate(() => (window.last.since = -1));
      live.cut();
      await expect.poll(live.notice, PATIENCE).toBe('Reconectando…');
      if (how === 'lost') lose(world);
      else win(world);
      await expect.poll(() => world.phase, PATIENCE).toBe(how === 'lost' ? Phase.Lost : Phase.Won);
      live.reconnect();
      await page.waitForSelector('#lobby.told[open]', PATIENCE);
      expect(await page.evaluate(() => window.last.since)).toBe(-1);
      expect(await read(page)).toMatchObject({ film: false, curtain: false });
    },
  );

  it('if somebody else starts again meanwhile, it gives way to the game', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    lose(await far(live, 1));
    await told(page);
    const [room] = live.manager.rooms.values();
    room.host.command(0, { t: 'restart' });
    await page.waitForSelector('#lobby:not([open])', PATIENCE);
    await expect.poll(() => read(page)).toMatchObject({ film: false, curtain: false, tree: false, hud: 'visible' });
    await expect.poll(live.tick).toBeGreaterThan(10);
    // What the new game wants is not what the scene leaves.
    expect(await page.evaluate(() => (window.__ce!.view as unknown as View).later.isWanted('day'))).toBe(true);
  });

  it('for whoever asks for calm there are two pictures, and nothing moves in them', async ({ expect, live }) => {
    await live.open((page) => page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]));
    const { page } = live;
    lose(await far(live, 0));
    await told(page);
    const places = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          window.last.until = Infinity;
          const seen = new Set<string>(),
            view = window.__ce!.view as unknown as View;
          (function look(): void {
            const film = view['film'];
            if (film) seen.add(`${film.x} ${film.y} ${film.scale.x}`);
            if (document.querySelector('#lobby')!.classList.contains('told')) resolve(seen.size);
            else requestAnimationFrame(look);
          })();
        }),
    );
    expect(places).toBe(2);
    await expect.poll(() => page.$('#lobby.ready, #lobby.calm')).not.toBeNull();
  });

  it('with no drawings there is the tree, as always', async ({ expect, live }) => {
    live.meet((path, answer, give) => {
      if (/\/vistas-.*\.webp$/.test(path)) answer.writeHead(404).end();
      else give();
    });
    await live.open();
    const { page } = live;
    const { world } = await live.play(0);
    Object.assign(world, { distance: BEAST.journey * 0.6 });
    await page.waitForFunction(() => {
      const view = window.__ce!.view as unknown as View;
      return view.epilogue && view['sources'].has('entrance');
    }, PATIENCE);
    lose(world);
    await page.waitForSelector('#lobby.told[open]', PATIENCE);
    expect((await read(page)).film).toBe(false);
  });
});
