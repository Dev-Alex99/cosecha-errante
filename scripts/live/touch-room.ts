import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Feat, Guest, Phase, RUINS } from '../../packages/shared/src/index.ts';
import { goesAs } from '../../packages/client/src/who-texts.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { tooSmall } from '../ver/fingertip.ts';
import { Live } from '../ver/live.ts';
import { overText, settled } from '../ver/over.ts';
import { PHONES, onPhone, tap, worldOf } from '../ver/phone.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** With the fingers, what is opened out of the game: the menus, the room and the page of who each one is. */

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
    await live.open((page) => onPhone(page));
    await use(live);
  },
});

const FIRST = { level: 1, given: [], relic: false },
  // With its hats, those that have been won and those that have not.
  WHOLE_INN = { ...RUINS, works: { [Building.Inn]: { ...FIRST, level: 2 } }, feats: [Feat.Queen, Feat.Journey] },
  WITH_SEEDS = { ...RUINS, works: { [Building.Inn]: FIRST, [Building.Seedhouse]: FIRST } },
  WITH_BOTH = { ...WHOLE_INN, works: { ...WHOLE_INN.works, [Building.Seedhouse]: FIRST } };

describe.concurrent('out of the game, with the fingers', { timeout: 60_000 }, () => {
  for (const [width, height] of [
    [844, 390],
    [667, 375],
  ] as const)
    it(`nothing is smaller than a fingertip, in ${width}x${height}`, async ({ expect, live }) => {
      await live.calm();
      const { page } = live,
        small: Record<string, string[]> = {};
      await onPhone(page, width, height);
      await page.waitForSelector('body.touch');
      const look = async (name: string, box: string) => void (small[name] = await tooSmall(page, box));
      await look('menu', '#menu');
      expect(await page.$eval('#menu', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      for (const name of ['Story', 'Volume', 'Keys', 'Credits']) {
        await page.tap(`#open${name}`);
        const dialog = `#${name.toLowerCase()}[open]`;
        await page.waitForSelector(dialog);
        await look(name, dialog);
        await page.$eval(dialog, (el) => (el as HTMLDialogElement).close());
      }
      await page.tap('#create');
      await page.waitForSelector('#lobby.grown[open]');
      await look('room', '#lobby');
      const world = worldOf(live);
      world.setVillage(WHOLE_INN);
      await page.waitForSelector('#going:not([hidden])');
      await page.waitForSelector('#lobby.tight');
      await expect.poll(() => page.$eval('#lobby', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      await look('inn', '#lobby');
      await page.tap('#whoOpen');
      await page.waitForSelector('#who.grown[open]');
      await look('who', '#who');
      expect(await page.$eval('#who', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      await page.tap('#whoGuests label:nth-of-type(3)');
      await expect.poll(() => world.players.get(0)!.guest).toBe(Guest.Muleteer);
      await page.tap('#who button');
      await page.waitForSelector('#who:not([open])');
      await page.tap('#go');
      await page.waitForSelector('#touch');
      // While the camera comes down there is nothing to pause.
      await expect
        .poll(async () => {
          await tap(page, '.round[data-key]');
          return page.$eval('#pause', (el) => (el as HTMLDialogElement).open);
        })
        .toBe(true);
      await look('pause', '#pause');
      // None of those of the game looks as if it could be pressed.
      const seen = () =>
        page.$$eval(
          '.round, .pick',
          (all) => all.filter((el) => el.checkVisibility({ visibilityProperty: true })).length,
        );
      expect(await seen()).toBe(0);
      await page.$eval('#pause', (el) => (el as HTMLDialogElement).close());
      await expect.poll(seen).toBe(6);
      world.phase = Phase.Won;
      await page.waitForSelector('#lobby.ready');
      await look('end', '#lobby');
      expect(Object.entries(small).filter(([, those]) => those.length > 0)).toEqual([]);
    });

  it('with an inn, and whoever fits in the room, what sets off is seen in the lowest phones', async ({
    expect,
    live,
  }) => {
    await live.calm();
    const { page } = live;
    await page.waitForSelector('body.touch');
    await page.tap('#create');
    await page.waitForSelector('#lobby.grown[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (const name of ['Ana', 'Sole', 'Bernardina']) await live.joinRoom(code, name);
    /** All that can be pressed there is on the screen, and as large as a fingertip. */
    const fits = async (box: string, where: string): Promise<void> => {
      const hidden = () => page.$eval(box, (el) => el.scrollHeight - el.clientHeight);
      await expect.poll(hidden, { message: `${box} ${where}` }).toBe(0);
      const small = () => tooSmall(page, box);
      await expect.poll(small, { message: `${box} ${where}` }).toEqual([]);
      const out = await page.$$eval(
        `${box} :is(button, label)`,
        (all) => all.filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth).length,
      );
      expect(out, `${box} ${where}`).toBe(0);
    };
    // Also with what is chosen in the seedhouse, and with the guest of whom there is most to say.
    for (const [village, chosen, guest] of [
      [WHOLE_INN, '#going', Guest.Usual],
      [WITH_SEEDS, '#seeds', Guest.Usual],
      [WITH_BOTH, '#seeds', Guest.Glutton],
    ] as const) {
      worldOf(live).setVillage(village);
      worldOf(live).setGuest(0, guest);
      await page.waitForFunction((sel) => document.querySelector(sel)?.checkVisibility(), {}, chosen);
      const going = () => page.$eval('#going', (el) => el.textContent);
      await expect.poll(going).toContain(goesAs(guest));
      for (const [width, height] of PHONES) {
        await onPhone(page, width, height);
        await fits('#lobby', `${chosen} ${guest} ${width}x${height}`);
        if (guest === Guest.Glutton) {
          await settled(page, expect);
          const said = await going();
          expect((await page.evaluate(overText)).covered.filter((one) => said.includes(one))).toEqual([]);
        }
        if (chosen !== '#going') continue;
        await page.tap('#whoOpen');
        await page.waitForSelector('#who.grown[open]');
        await fits('#who', `${width}x${height}`);
        await page.tap('#who button');
        await page.waitForSelector('#who:not([open])');
      }
    }
  });
});
