import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Crop, EnemyKind, RUINS, type BuildingId, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { overText, settled } from '../ver/over.ts';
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
/** The only room that there is gets one in its village, and those others. */
function withSeedhouse({ manager }: Live, ...others: BuildingId[]): World {
  const [{ host }] = manager.rooms.values(),
    up = { level: 1, given: [], relic: false };
  host.world.setVillage({
    ...RUINS,
    works: Object.fromEntries([Building.Seedhouse, ...others].map((id) => [id, up])),
  });
  return host.world;
}
/** What is written in the same place as the seeds. */
const overSeeds = (): string[] => {
  const boxes = (sel: string) =>
    [...document.querySelectorAll(sel)].flatMap((el) => {
      const inside = document.createRange();
      inside.selectNodeContents(el);
      return [...inside.getClientRects()].map((box) => ({ says: el.textContent, box }));
    });
  const seeds = boxes('#seeds :is(legend, b)').filter(({ box }) => box.width > 0);
  return boxes('#tale .said, #difficulty, #guests').flatMap(({ says, box }) =>
    seeds.some(
      ({ box: { left, right, top, bottom } }) =>
        left < box.right && right > box.left && top < box.bottom && bottom > box.top,
    )
      ? says
      : [],
  );
};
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
        line: 'Sin cebolla no hay nube que los frene, ni lluvia para los bancales.',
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
  it('fit in the room with those who stay at the inn, and have a corner of their own when the journey is over', async ({
    expect,
    live,
  }) => {
    await live.open();
    const { page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    for (const name of ['Maximiliana Wu', 'Maximiliano Wu', 'Maximilianus'])
      await live.joinRoom(new URL(page.url()).searchParams.get('sala')!, name);
    // With everything raised, which is when there is more to say of the village.
    const world = withSeedhouse(live, Building.Inn, Building.Granary, Building.Workshop, Building.Lookout);
    await page.waitForSelector('#guests:not([hidden])');
    for (const [width, height] of [
      [1280, 720],
      [960, 540],
      [640, 360],
    ]) {
      await page.setViewport({ width, height });
      await expect
        .poll(() => page.evaluate(readSeeds), { message: `${width}x${height}` })
        .toMatchObject({ seen: true, fits: true });
      await settled(page, expect);
      expect((await page.evaluate(overText)).covered, `${width}x${height}`).toEqual([]);
    }
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    world.hurtBeast(9999, EnemyKind.Tick);
    await page.waitForSelector('#lobby.told.ready', { timeout: 20_000 });
    expect(await page.evaluate(overSeeds)).toEqual([]);
    const out = (): Promise<string[]> =>
      page.$$eval('#tale .said > *', (all) =>
        all.filter((el) => el.getBoundingClientRect().right > innerWidth).map((el) => el.textContent),
      );
    await expect.poll(out).toEqual([]);
    await page.click('#seeds label:nth-of-type(1)');
    await expect.poll(() => world.seeds).toEqual([Crop.Onion, Crop.Chili, Crop.Pumpkin]);
  });
});
