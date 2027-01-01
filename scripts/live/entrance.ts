import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { CUTS } from '../../packages/client/src/entrance/script.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { BETWEEN, pressAt } from '../ver/presses.ts';
import { MENU, PATIENCE, arrives, come, goesOn, jumps, read, takesItsTime } from '../ver/scene.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The scene that opens the game the first time, as whoever sees it finds it: the rest of the tools open without it.
// Nothing here waits for a time that somebody has guessed, nor supposes how far it has got: see ver/scene.ts.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const opens = (prepare?: (page: Page) => Promise<void>) =>
  test.extend<{ live: Live }>({
    live: async ({ onTestFinished }, use) => {
      const live = new Live(opened.browser, dist);
      onTestFinished(() => live.close());
      await live.open(prepare);
      await use(live);
    },
  });
const it = opens(takesItsTime);
/** For what happens because the page is in a hurry. */
const hurried = opens();

declare global {
  interface Window {
    /** When each thing was pressed or let go, and when the page got to it. */
    pointed: [at: number, known: number][];
    /** The clicks that the page has got, and those of them that got to the button to play. */
    clicks: { all: number; solo: number };
  }
}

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
      await jumps(page, at);
      await page.keyboard.press('Space');
      await expect.poll(() => read(page)).toEqual(MENU);
      await page.waitForSelector('#entrance', { hidden: true });
      await page.click('#solo');
      await expect.poll(live.tick).toBeGreaterThan(5);
    },
  );

  it('is told once, and again from the menu', async ({ expect, live }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    await page.mouse.click(400, 300);
    await expect.poll(() => read(page)).toEqual(MENU);
    await come(page);
    await expect.poll(() => read(page)).toEqual(MENU);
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
    const arrived = page.waitForResponse((answer) => /\/vistas-.*\.webp$/.test(answer.url()));
    bring();
    await arrived;
    // Once nothing of what was asked for is on its way.
    await page.evaluate(() => window.told().view.later.want([]));
    await expect.poll(() => read(page)).toEqual(MENU);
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
    await expect.poll(seen).toBe(1);
    await goesOn(page, 4);
    await expect.poll(seen).toBeCloseTo(0.55);
    await page.mouse.move(300, 300);
    await page.mouse.move(320, 300);
    await expect.poll(seen).toBe(1);
    await goesOn(page, 8);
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
        window.clicks = { all: 0, solo: 0 };
        addEventListener('click', () => window.clicks.all++, true);
        // Whatever the menu does not let through does not get here.
        addEventListener('click', (e) => {
          if ((e.target as Element).id === 'solo') window.clicks.solo++;
        });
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
      const clicks = () => page.evaluate(() => window.clicks);
      await press(times);
      await expect.poll(clicks).toEqual({ all: times, solo: 0 });
      await expect.poll(() => read(page)).toEqual(MENU);
      expect(await page.evaluate(() => window.__ce!.game !== null)).toBe(false);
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
        return (await clicks()).solo;
      };
      await expect.poll(plays).toBeGreaterThan(0);
      await expect.poll(live.tick).toBeGreaterThan(5);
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
    await page.waitForFunction(() => window.told().sound?.library.buffers.has('entrance'), PATIENCE);
    const hears = () =>
      page.evaluate(() => {
        const { ctx, muted } = window.told().sound!.player;
        return [ctx?.state ?? 'none', muted, document.querySelector<HTMLElement>('#entrance .loud')!.hidden];
      });
    expect(await hears()).toEqual(['none', false, false]);
    await page.keyboard.press('m');
    await expect.poll(hears).toEqual(['running', false, true]);
    // And something of the scene does sound: between here and there are its first blows.
    await page.evaluate(() => {
      const { mixer } = window.told().sound!.player;
      const start = mixer!.start.bind(mixer);
      mixer!.start = (voice) => {
        document.body.dataset['sounds'] = 'yes';
        start(voice);
      };
    });
    await jumps(page, CUTS.leg);
    await expect.poll(() => page.evaluate(() => document.body.dataset['sounds'])).toBe('yes');
    await page.keyboard.press('m');
    await expect.poll(hears).toEqual(['running', true, false]);
    await page.keyboard.press('m');
    await expect.poll(hears).toEqual(['running', false, true]);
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

    hurried('it can be skipped already, and by itself it leaves the menu soon', async ({ expect, live }) => {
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
        await page.waitForSelector('html[data-waited]');
      };
      // By the time somebody asks, it may already be over.
      await page.evaluateOnNewDocument(() => {
        new MutationObserver(() => {
          if (document.querySelector('body[data-entrance]')) document.documentElement.dataset['waited'] = '';
        }).observe(document, { subtree: true, childList: true, attributeFilter: ['data-entrance'] });
      });
      const origin = new URL(page.url()).origin;
      await open();
      await expect.poll(() => visibility(page)).toBe('visible');
      // Nobody has seen it: it will be told another day.
      expect(await seen(page)).toBeNull();
      give();
      await page.goto(`${origin}/`);
      await takesItsTime(page);
      await open();
      await page.keyboard.press('Space');
      expect(await visibility(page)).toBe('visible');
      expect(await seen(page)).toBe('yes');
      give();
    });

    hurried(
      'whoever is already reading the menu goes on with it, and is told another day',
      async ({ expect, live }) => {
        const { page } = live;
        await page.setCacheEnabled(false);
        const held: (() => void)[] = [];
        let isRead = false;
        live.meet((path, _, answer) => {
          if (isRead || !/\/index-.*\.js$/.test(path)) answer();
          else held.push(answer);
        });
        const comes = come(page);
        // The page itself knows for how long there has been something to read.
        const reads = (): boolean => {
          const [painted] = performance.getEntriesByName('first-contentful-paint');
          return painted !== undefined && performance.now() - painted.startTime > 2100;
        };
        await expect.poll(() => page.evaluate(reads).catch(() => false), PATIENCE).toBe(true);
        isRead = true;
        for (const give of held) give();
        await comes;
        expect((await read(page)).tells).toBe(false);
        expect(await seen(page)).toBeNull();
      },
    );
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
    await expect.poll(async () => (await read(page)).menu).toBe('visible');
    await page.click('#solo');
    await page.click('#openStory');
    await page.click('#openScene');
    expect((await read(page)).tells).toBe(true);
    isHeld = false;
    for (const give of waiting) give();
    await expect.poll(live.tick).toBeGreaterThan(5);
    await expect.poll(() => read(page)).toMatchObject({ tells: false, apart: false, looks: false });
    await expect.poll(() => page.$('#entrance')).toBeNull();
  });

  it('with the tab hidden midway, it goes on from there', async ({ expect, live }) => {
    const { page } = live;
    await come(page);
    await arrives(page);
    await jumps(page, 1);
    // The most that it goes on in one frame: what was lost while nobody looked would be made up for in one.
    await page.evaluate(() => {
      const { film } = window.told().prologue;
      let before = film!.time;
      document.body.dataset['leaps'] = '0';
      (function look(): void {
        const leap = film!.time - before;
        before = film!.time;
        document.body.dataset['leaps'] = String(Math.max(leap, Number(document.body.dataset['leaps'])));
        requestAnimationFrame(look);
      })();
    });
    await goesOn(page, CUTS.dawn);
    // A page that is frozen does not answer. However long it is, it is more than a frame.
    const wake = await live.freeze();
    await new Promise((resolve) => void setTimeout(resolve, 1500));
    await wake();
    const { time } = await read(page);
    await expect.poll(async () => (await read(page)).time).toBeGreaterThan(time! + 0.1);
    expect(await page.evaluate(() => Number(document.body.dataset['leaps']))).toBeLessThan(0.11);
    expect((await read(page)).tells).toBe(true);
  });

  hurried('goes to the menu if it does not arrive', async ({ expect, live }) => {
    const { page } = live;
    live.meet((path, answer, give) => {
      if (path.includes('/entrance-')) answer.writeHead(404).end();
      else give();
    });
    await come(page);
    await expect.poll(() => read(page), PATIENCE).toEqual(MENU);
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
      await jumps(page, at);
      await goesOn(page, at + 0.25);
      await expect.poll(async () => (await read(page)).time).toBeGreaterThan(at + 0.2);
    }
    await jumps(page, CUTS.ends);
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
        await jumps(page, at);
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
      // The longest thing that is read.
      await jumps(page, 32);
      const boxes = await page.evaluate(() => {
        const words = document.createRange();
        words.selectNodeContents(document.querySelector('#entrance p')!);
        const buttons = [...document.querySelectorAll('#entrance button')];
        return [words, ...buttons].map((one) => one.getBoundingClientRect().toJSON() as DOMRect);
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
    // What is seen in each moment that it tells, until three of them have gone by.
    const seen = page.evaluate(
      () =>
        new Promise<Record<string, string[]>>((resolve) => {
          const all: Record<string, string[]> = {};
          (function look(): void {
            const { prologue, view } = window.told(),
              moment = (all[prologue.film!.time] ??= []),
              now = JSON.stringify(view.look);
            if (moment.at(-1) !== now) moment.push(now);
            if (Object.keys(all).length > 3) resolve(all);
            else requestAnimationFrame(look);
          })();
        }),
    );
    await goesOn(page);
    // The first one is the second 0, before it starts, and the last one has only begun.
    const [, ...moments] = Object.values(await seen);
    expect(moments.map((looks) => looks.length)).toEqual([1, 1, 1]);
  });
});
