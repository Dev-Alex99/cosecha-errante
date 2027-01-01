import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { BEAST, Biome, DAY_TICKS, Leg, sec, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** From the village to the next land: everybody falls asleep, and the beast opens an eye (packages/client/src/render/eye.ts). */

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

/** At the village, with all that is seen on the way out. They go in two seconds. */
async function leaves(live: Live): Promise<World> {
  const { world } = await live.play(0);
  Object.assign(world, { leg: Leg.Village, distance: BEAST.journey, clock: DAY_TICKS / 2, route: Biome.Volcano });
  return world;
}
const goes = (world: World): void => void (world.clock = DAY_TICKS - sec(2));

interface Frame {
  /** The eye is there, and the land comes out of it. */
  eye: boolean;
  opens: boolean;
  /** Where the camera is, in units of the world. */
  x: number;
  y: number;
  scale: number;
  title: string;
}
/** What is seen in each frame, from when it gets dark until it has been light for a while. */
const watch = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Frame[]>((resolve) => {
        const all: Frame[] = [],
          asleep = document.querySelector('#asleep')!;
        let dimmed = Infinity;
        (function look(): void {
          const { sight } = window.__ce!.view as unknown as { sight: { x: number; y: number; scale: number } },
            style = getComputedStyle(asleep),
            dark = Number(style.opacity) > 0;
          if (dark)
            all.push({
              eye: asleep.querySelector('canvas') !== null,
              opens: parseFloat(style.maskImage.split('(')[1] ?? '') > 0,
              x: sight.x + innerWidth / sight.scale / 2,
              y: sight.y + innerHeight / sight.scale / 2,
              scale: sight.scale,
              title: document.querySelector('#title.show') ? document.querySelector('#banner')!.textContent : '',
            });
          if (dark) dimmed = performance.now();
          // Nothing fades in a page that nobody looks at: it is light for a moment before the eye opens.
          if (performance.now() - dimmed > 500) resolve(all);
          else requestAnimationFrame(look);
        })();
      }),
  );

describe.concurrent('the way out of the village', { timeout: 60_000 }, () => {
  it('the next land comes out of the eye of the beast, already seen from far and without moving', async ({
    expect,
    live,
  }) => {
    await live.open();
    const world = await leaves(live);
    await live.page.waitForFunction(() => (window.__ce!.view as unknown as { eye: object | null }).eye);
    // Something is still being said when it gets dark: here, which land this is.
    await live.page.waitForSelector('#title.show');
    goes(world);
    const seen = await watch(live.page),
      opening = seen.filter(({ opens }) => opens);
    expect(seen.filter(({ eye }) => eye).length).toBeGreaterThan(5);
    expect(opening.length).toBeGreaterThan(3);
    // Since the land is seen. The whole beast fits, and the camera is where it is going to stay.
    const [first] = opening,
      last = opening.at(-1)!;
    expect(first.scale).toBeCloseTo(last.scale, 2);
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeLessThan(6);
    // Which day it is comes out with it, and not when nobody can read it any more.
    expect(seen[0].title).toContain('Bosque');
    expect(last.title).toContain('Día');
    expect(opening.filter(({ title }) => title.includes('Bosque'))).toEqual([]);
  });

  it('for whoever asks for calm it only gets dark, and light again', async ({ expect, live }) => {
    await live.open((page) => page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]));
    const world = await leaves(live);
    goes(world);
    const seen = await watch(live.page);
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.filter(({ eye, opens }) => eye || opens)).toEqual([]);
  });

  it('if the network goes while it is dark, it is told over it', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const world = await leaves(live);
    await page.waitForFunction(() => (window.__ce!.view as unknown as { eye: object | null }).eye);
    /** Whether the dark is over that, or under it. */
    const isOver = (name: string) =>
      page.evaluate((name) => {
        const one = document.querySelector<HTMLElement>(name)!,
          asleep = document.querySelector<HTMLElement>('#asleep')!,
          { left, top, width, height } = one.getBoundingClientRect();
        // Nobody can press either of them.
        for (const el of [one, asleep]) el.style.pointerEvents = 'auto';
        const found = document.elementsFromPoint(left + width / 2, top + height / 2);
        return found.find((el) => el === one || el === asleep) === asleep;
      }, name);
    goes(world);
    await page.waitForSelector('#asleep.on');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await isOver('#clock')).toBe(true);
    live.cut();
    await expect.poll(live.notice).toBe('Reconectando…');
    expect(await page.$eval('#asleep', (el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.9);
    expect(await isOver('#notice')).toBe(false);
    live.reconnect();
    await expect.poll(live.notice).toBe('');
  });
});
