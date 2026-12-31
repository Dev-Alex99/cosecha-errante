import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Crop, RUINS, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// Which three crops the beast carries, chosen in the room.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

/** Not open yet. */
const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await use(live);
  },
});
/** The only room that there is gets one in its village. */
function withSeedhouse({ manager }: Live): World {
  const [{ host }] = manager.rooms.values();
  host.world.setVillage({ ...RUINS, works: { [Building.Seedhouse]: { level: 1, given: [], relic: false } } });
  return host.world;
}
const readSeeds = () => {
  const box = document.querySelector('#seeds');
  if (!box) return null;
  return {
    seen: box.checkVisibility(),
    home: box.querySelector('label:has(:checked) b')?.textContent,
    line: box.querySelector('p')!.textContent,
    fits: document.querySelector('#go')!.getBoundingClientRect().bottom <= innerHeight,
    beds: [...document.querySelectorAll('#seeds canvas')].filter((one) =>
      (one as HTMLCanvasElement)
        .getContext('2d')!
        .getImageData(0, 0, 16, 16)
        .data.some((value) => value > 0),
    ).length,
  };
};

describe.concurrent('the seeds', { timeout: 60_000 }, () => {
  it('with a seedhouse one touch says what stays at home, everybody sees it, and it is what the beast carries', async ({
    expect,
    live,
  }) => {
    await live.open();
    const { page } = live;
    await page.setViewport({ width: 640, height: 360 });
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    expect(await page.$eval('#seeds', (el) => el.checkVisibility()), 'nothing to choose').toBe(false);
    const world = withSeedhouse(live);
    await expect
      .poll(() => page.evaluate(readSeeds))
      .toEqual({
        seen: true,
        home: 'Cebolla',
        line: 'Sin cebolla no hay nube que los frene, ni llanto que riegue los bancales.',
        fits: true,
        beds: 4,
      });
    await page.click('#seeds label:nth-of-type(2)');
    await expect.poll(() => page.evaluate(readSeeds)).toMatchObject({ home: 'Chile', fits: true });
    expect(world.seeds).toEqual([Crop.Corn, Crop.Onion, Crop.Pumpkin]);
    await page.click('#go');
    await expect
      .poll(() => page.$$eval('#slots .slot small', (all) => all.map((one) => one.textContent)))
      .toEqual(['1 · Ráfaga', '2 · Llanto', '3 · Bomba']);
  });

  it('are also chosen in the window that the room is when what grows around it never comes', async ({
    expect,
    live,
  }) => {
    live.meet((path, answer, give) => (/\/assets\/room-/.test(path) ? answer.writeHead(503).end() : give()));
    // Without waiting for all the code, which is never going to be here.
    await live.open(undefined, true);
    const { page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const world = withSeedhouse(live);
    await expect
      .poll(() => page.evaluate(readSeeds), { timeout: 20_000 })
      .toMatchObject({ seen: true, home: 'Cebolla', fits: true, beds: 4 });
    expect(await page.$eval('#lobby', (el) => el.classList.contains('grown'))).toBe(false);
    await page.click('#seeds label:nth-of-type(3)');
    await expect.poll(() => world.seeds).toEqual([Crop.Corn, Crop.Chili, Crop.Onion]);
  });
});
