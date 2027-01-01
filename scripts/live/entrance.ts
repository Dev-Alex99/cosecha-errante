import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { CUTS, MOMENTS } from '../../packages/client/src/entrance/script.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { BETWEEN, pressAt } from '../ver/presses.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The scene that opens the game the first time, as whoever sees it finds it: the rest of the tools open without it.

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

/** What the page has of it. By hand: the types of the real ones bring what only Vite understands. */
interface Told {
  prologue: { isTold: boolean; film: { time: number; close: () => void; frame: () => boolean } | null };
  sound: {
    library: { buffers: Map<string, unknown> };
    player: { ctx: AudioContext | null; muted: boolean; mixer: { start: (voice: unknown) => void } | null };
  } | null;
  view: { film: object | null; look: object | null; sources: Map<string, unknown> };
}
declare global {
  interface Window {
    /** The same as `__ce`. */
    told: () => Told;
    /** When each thing was pressed or let go, and when the page got to it. */
    pointed: [at: number, known: number][];
  }
}

/** Opens the game again, with the scene if it has to be told. */
async function come(page: Page, search = ''): Promise<void> {
  const { origin } = new URL(page.url());
  await page.goto('about:blank');
  await page.goto(`${origin}/${search}#escena`);
  await loaded(page);
  await page.evaluate(() => (window.told = () => window.__ce as unknown as Told));
}
const arrives = (page: Page) => page.waitForFunction(() => window.told().prologue.film !== null);

/** What there is on the page. */
const read = (page: Page) =>
  page.evaluate(() => {
    const { prologue, view } = window.told();
    return {
      tells: prologue.isTold,
      time: prologue.film?.time ?? null,
      menu: getComputedStyle(document.querySelector('#menu')!).visibility,
      apart: view.film !== null,
      looks: view.look !== null,
      drawings: view.sources.has('entrance') || view.sources.has('vistas'),
    };
  });
/** Nothing of it is left. */
const MENU = { tells: false, time: null, menu: 'visible', apart: false, looks: false, drawings: false };

describe.concurrent('the scene that opens the game', { timeout: 60_000 }, () => {
  it.for([
    ['on the shell', 1],
    ['beside it', CUTS.leg + 1],
    ['in the evening', CUTS.feed + 0.5],
  ] as const)(
    'a key pressed %s leaves the menu, and the game can be played at once',
    async ([, at], { expect, live }) => {
      const { page } = live;
      await come(page);
      await arrives(page);
      await page.evaluate((to) => {
        window.told().prologue.film!.time = to;
      }, at);
      await page.waitForFunction((to) => (window.told().prologue.film?.time ?? 0) > to, {}, at);
      await page.keyboard.press('Space');
      await expect.poll(() => read(page)).toEqual(MENU);
      await page.waitForSelector('#entrance', { hidden: true });
      await page.click('#solo');
      await expect.poll(live.tick).toBeGreaterThan(5);
    },
  );

  it('in a first visit the beast speaks when it is over, and not before', async ({ expect, live }) => {
    const { page } = live;
    await live.forget();
    await come(page);
    await arrives(page);
    await page.evaluate(() => {
      const seen = { over: 0, asks: 0, both: false };
      Object.assign(window, { seen });
      (function look(): void {
        const asks = document.querySelector('#lesson.on') !== null,
          { isTold } = window.told().prologue;
        seen.both ||= asks && (isTold || document.querySelector('#banner.show > span') !== null) && seen.asks === 0;
        if (!isTold) seen.over ||= performance.now();
        if (asks) seen.asks ||= performance.now();
        else requestAnimationFrame(look);
      })();
    });
    await page.keyboard.press('Space');
    await expect.poll(() => read(page)).toEqual(MENU);
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    await page.click('#go');
    const seen = await page.waitForFunction(() => {
      const all = (window as unknown as { seen: { over: number; asks: number; both: boolean } }).seen;
      return all.asks > 0 && all;
    });
    const { over, asks, both } = (await seen.jsonValue()) as { over: number; asks: number; both: boolean };
    expect(both).toBe(false);
    // What sounded in it has died away.
    expect(asks - over).toBeGreaterThan(1000);
  });

  it('is told once, and again from the menu', async ({ expect, live }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    await page.mouse.click(400, 300);
    await expect.poll(() => read(page)).toEqual(MENU);
    await come(page);
    expect(await read(page)).toEqual(MENU);
    await page.click('#openStory');
    await page.click('#openScene');
    expect(await page.$eval('#story', (el) => el.hasAttribute('open'))).toBe(false);
    await arrives(page);
    expect((await read(page)).menu).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect.poll(() => read(page)).toEqual(MENU);
  });

  it('skipped while its drawings are on their way, none of them stays', async ({ expect, live }) => {
    const { page } = live;
    let isHeld = (): void => {};
    const held = new Promise<void>((resolve) => (isHeld = resolve));
    let bring = (): void => {};
    live.meet((path, _, give) => {
      if (!/\/vistas-.*\.webp$/.test(path)) return give();
      bring = give;
      isHeld();
    });
    await come(page);
    await arrives(page);
    await held;
    await page.keyboard.press('Space');
    await expect.poll(async () => (await read(page)).tells).toBe(false);
    bring();
    await new Promise((resolve) => void setTimeout(resolve, 1000));
    expect(await read(page)).toEqual(MENU);
  });

  it('whoever comes with a link does not wait for it', async ({ expect, live }) => {
    const code = await live.friendsRoom();
    await come(live.page, `?sala=${code}`);
    expect((await read(live.page)).tells).toBe(false);
  });

  it('whoever goes back to their game does not wait for it either', async ({ expect, live }) => {
    const { page } = live;
    await live.play(0);
    // As if it had never been told: only the game keeps it from being so.
    await page.evaluate(() => localStorage.removeItem('ce:entrance'));
    await come(page);
    expect((await read(page)).tells).toBe(false);
    await expect.poll(live.tick).toBeGreaterThan(5);
  });

  it('what can be pressed is dim for whoever only looks, and comes back with the mouse or the keyboard', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    const seen = () => page.$eval('#entrance button:last-child', (el) => Number(getComputedStyle(el).opacity));
    expect(await seen()).toBe(1);
    await expect.poll(seen).toBeCloseTo(0.55);
    await page.mouse.move(300, 300);
    await page.mouse.move(320, 300);
    await expect.poll(seen).toBe(1);
    await expect.poll(seen).toBeCloseTo(0.55);
    await page.keyboard.press('Tab');
    await expect.poll(seen).toBe(1);
    expect((await read(page)).tells).toBe(true);
  });

  it.for([
    ['a finger', 1, 0],
    ['two fingers in a row', 2, 0],
    ['two clicks in a row', 2, 0],
    ['two fingers in a row while the page is busy', 2, 400],
    ['two clicks in a row while the page is busy', 2, 400],
  ] as const)(
    'skipped over the button to play with %s, no game starts, and a moment later it can be pressed',
    async ([how, times, busy], { expect, live }) => {
      const { page } = live;
      await page.evaluateOnNewDocument((ms) => {
        window.pointed = [];
        for (const type of ['pointerdown', 'pointerup'])
          addEventListener(type, (e) => void window.pointed.push([e.timeStamp, performance.now()]), true);
        // What the page does after having known that it was let go keeps it from getting to whatever comes next.
        const works = (): void => {
          const from = performance.now();
          while (performance.now() - from < ms);
        };
        addEventListener('pointerup', works, { once: true });
      }, busy);
      await come(page);
      await arrives(page);
      const { x, y } = await page.$eval('#solo', (el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
      });
      const press = (count = 1) => pressAt(page, how.includes('clicks') ? 'mouse' : 'finger', x, y, count);
      const rest = (ms: number) => new Promise((resolve) => void setTimeout(resolve, ms));
      await press(times);
      await rest(500);
      expect(await page.evaluate(() => window.__ce!.game !== null)).toBe(false);
      expect(await read(page)).toEqual(MENU);
      expect(await page.$eval('#status', (el) => el.textContent)).toBe('');
      if (times === 2) {
        // That it was what it says: pressed right after the first one, and known as late as the page was busy.
        const [, [lifted, known], [again, late]] = await page.evaluate(() => window.pointed);
        expect(again - lifted).toBeCloseTo(BETWEEN, -1);
        expect(late - known).toBeGreaterThanOrEqual(busy);
      }
      // A slow machine takes longer to paint the menu, and until then nothing in it is pressed.
      const plays = async () => {
        await press();
        await rest(400);
        return live.tick();
      };
      await expect.poll(plays).toBeGreaterThan(5);
    },
  );

  it('its key turns the sound on for whoever has not touched the page, then mutes it, and then not', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } });
    });
    await come(page);
    await arrives(page);
    await page.waitForFunction(() => window.told().sound?.library.buffers.has('entrance'));
    const hears = () =>
      page.evaluate(() => {
        const { ctx, muted } = window.told().sound!.player;
        return [ctx?.state ?? 'none', muted, document.querySelector<HTMLElement>('#entrance .loud')!.hidden];
      });
    expect(await hears()).toEqual(['none', false, false]);
    await page.keyboard.press('m');
    await expect.poll(hears).toEqual(['running', false, true]);
    // And something of the scene does sound.
    const level = await page.evaluate(async (at) => {
      const { prologue, sound } = window.told();
      const { mixer } = sound!.player;
      let started = 0;
      const start = mixer!.start.bind(mixer);
      mixer!.start = (voice) => {
        started++;
        start(voice);
      };
      prologue.film!.time = at;
      await new Promise((resolve) => void setTimeout(resolve, 600));
      return started;
    }, MOMENTS.thuds[0] - 0.1);
    expect(level).toBeGreaterThan(0);
    await page.keyboard.press('m');
    expect(await hears()).toEqual(['running', true, false]);
    await page.keyboard.press('m');
    expect(await hears()).toEqual(['running', false, true]);
    expect((await read(page)).tells).toBe(true);
  });

  it.for(['close', 'frame'] as const)(
    'if its %s fails there is a menu all the same, and the game can be played',
    async (what, { expect, live }) => {
      const { page } = live;
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      await come(page);
      await arrives(page);
      await page.evaluate((name) => {
        window.told().prologue.film![name] = () => {
          throw new Error('broken on purpose');
        };
      }, what);
      if (what === 'close') await page.keyboard.press('Space');
      await expect.poll(async () => (await read(page)).menu).toBe('visible');
      expect(errors.join()).toContain('broken on purpose');
      if (what === 'close') await page.$eval('#entrance', (el) => el.remove());
      await page.click('#solo');
      await expect.poll(live.tick).toBeGreaterThan(5);
    },
  );

  describe('while the drawings of the menu do not come', () => {
    const visibility = (page: Page) => page.$eval('#menu', (el) => getComputedStyle(el).visibility);
    const seen = (page: Page) => page.evaluate(() => localStorage.getItem('ce:entrance'));

    it('it can be skipped already, and by itself it leaves the menu soon', async ({ expect, live }) => {
      const { page } = live;
      // It has already been open: what it has kept is not asked for.
      await page.setCacheEnabled(false);
      let give = (): void => {};
      live.meet((path, _, answer) => {
        if (/\/start-.*\.webp$/.test(path)) give = answer;
        else answer();
      });
      const open = async (): Promise<void> => {
        const { origin } = new URL(page.url());
        await page.goto('about:blank');
        await page.goto(`${origin}/#escena`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('body[data-entrance]');
      };
      const origin = new URL(page.url()).origin;
      await open();
      await expect.poll(() => visibility(page)).toBe('visible');
      // Nobody has seen it: it will be told another day.
      expect(await seen(page)).toBeNull();
      give();
      await page.goto(`${origin}/`);
      await open();
      await page.keyboard.press('Space');
      expect(await visibility(page)).toBe('visible');
      expect(await seen(page)).toBe('yes');
      give();
    });

    it('whoever is already reading the menu goes on with it, and is told another day', async ({ expect, live }) => {
      const { page } = live;
      await page.setCacheEnabled(false);
      live.meet((path, _, answer) => void setTimeout(answer, /\/index-.*\.js$/.test(path) ? 2600 : 0));
      await come(page);
      expect((await read(page)).tells).toBe(false);
      expect(await seen(page)).toBeNull();
    });
  });

  it('a game that was already asked for takes its place', async ({ expect, live }) => {
    const { page } = live;
    await page.setCacheEnabled(false);
    // Without a cache it is asked for twice: ahead of time, and when it is needed.
    let isHeld = true;
    const waiting: (() => void)[] = [];
    const held = new Promise<void>((resolve) => {
      live.meet((path, _, answer) => {
        if (!isHeld || !/\/solo-.*\.js$/.test(path)) return answer();
        waiting.push(answer);
        resolve();
      });
    });
    await come(page);
    await page.keyboard.press('Space');
    await held;
    await page.click('#solo');
    await page.click('#openStory');
    await page.click('#openScene');
    expect((await read(page)).tells).toBe(true);
    isHeld = false;
    for (const give of waiting) give();
    await expect.poll(live.tick).toBeGreaterThan(5);
    expect(await read(page)).toMatchObject({ tells: false, apart: false, looks: false });
    expect(await page.$('#entrance')).toBeNull();
  });

  it('with the tab hidden midway, it goes on from there', async ({ expect, live }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    await page.waitForFunction(() => (window.told().prologue.film?.time ?? 0) > 1);
    // A page that is frozen does not answer.
    const { time } = await read(page);
    const wake = await live.freeze();
    await new Promise((resolve) => void setTimeout(resolve, 1500));
    await wake();
    const after = await read(page);
    expect(after.tells).toBe(true);
    expect(after.time! - time!).toBeLessThan(1);
    await expect.poll(async () => (await read(page)).time).toBeGreaterThan(after.time! + 0.1);
  });

  it('goes to the menu if it does not arrive', async ({ expect, live }) => {
    const { page } = live;
    live.meet((path, answer, give) => {
      if (path.includes('/entrance-')) answer.writeHead(404).end();
      else give();
    });
    await come(page);
    await expect.poll(() => read(page), { timeout: 20_000 }).toEqual(MENU);
  });

  it('with the network gone midway, all of it is told with what is here', async ({ expect, live }) => {
    const { page } = live;
    const errors: unknown[] = [];
    page.on('pageerror', (error) => errors.push(error));
    // What the scene has in the first second, and nothing else.
    live.meet((path, answer, give) => {
      if (/\/(vistas|day|awakened|waking|night|sound|outlines)-/.test(path)) answer.writeHead(503).end();
      else give();
    });
    await come(page);
    await arrives(page);
    for (const at of [CUTS.hill, CUTS.leg, CUTS.forest, CUTS.ice, CUTS.feed, CUTS.night, CUTS.dawn]) {
      await page.evaluate((to) => {
        window.told().prologue.film!.time = to;
      }, at);
      await page.waitForFunction((to) => (window.told().prologue.film?.time ?? 0) > to + 0.2, {}, at);
    }
    await page.evaluate((to) => {
      window.told().prologue.film!.time = to;
    }, CUTS.ends - 0.2);
    await expect.poll(() => read(page)).toEqual(MENU);
    expect(errors).toEqual([]);
  });

  it('with the window changing midway, it always takes all of it', async ({ expect, live }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    for (const at of [1, CUTS.leg, CUTS.feed])
      for (const [width, height] of [
        [500, 700],
        [1280, 720],
      ]) {
        await page.evaluate((to) => {
          window.told().prologue.film!.time = to;
        }, at);
        await page.setViewport({ width, height });
        await expect
          .poll(() =>
            page.$eval('#stage canvas', (el) => {
              const { width, height } = el.getBoundingClientRect();
              return [Math.round(width), Math.round(height)];
            }),
          )
          .toEqual([width, height]);
      }
    expect((await read(page)).tells).toBe(true);
  });

  it.for([
    [640, 360],
    [1280, 720],
    [390, 844],
  ] as const)(
    'in %ix%i what there is to press and to read is seen, and none is over another',
    async (at, { expect, live }) => {
      const { page } = live;
      const [width, height] = at;
      await page.setViewport({ width, height });
      // As whoever has just opened it: nobody has touched the page yet.
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } });
      });
      await come(page);
      await arrives(page);
      await page.waitForFunction(() => document.querySelector('#entrance [role=status]')?.textContent !== '');
      const boxes = await page.evaluate(() => {
        const { film } = window.told().prologue;
        film!.time = 32;
        return new Promise<DOMRect[]>((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const words = document.createRange();
              words.selectNodeContents(document.querySelector('#entrance p')!);
              const buttons = [...document.querySelectorAll('#entrance button')];
              resolve([words, ...buttons].map((one) => one.getBoundingClientRect().toJSON() as DOMRect));
            }),
          );
        });
      });
      expect(boxes).toHaveLength(3);
      for (const [i, box] of boxes.entries()) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
        expect(box.bottom).toBeLessThanOrEqual(height);
        expect(box.height).toBeGreaterThan(20);
        for (const other of boxes.slice(i + 1))
          expect(
            box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top,
          ).toBe(true);
      }
      // With the keyboard, the first thing is the sound, which does not skip it.
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      expect((await read(page)).tells).toBe(true);
      expect(await page.$eval('#entrance .loud', (el) => el.checkVisibility())).toBe(false);
    },
  );

  it('with less movement, the same is told with pictures that stay still', async ({ expect, live }) => {
    const { page } = live;
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await come(page);
    await arrives(page);
    const looks = () =>
      page.evaluate(() => {
        const { prologue, view } = window.told();
        return { time: prologue.film!.time, look: JSON.stringify(view.look) };
      });
    await expect.poll(async () => (await looks()).time).toBeGreaterThan(0);
    const first = await looks();
    await new Promise((resolve) => void setTimeout(resolve, 400));
    expect(await looks()).toEqual(first);
    await expect.poll(async () => (await looks()).time).toBeGreaterThan(first.time + 1);
  });
});
