import { afterAll, beforeAll, describe, test } from 'vitest';
import { storeText } from '../../packages/client/src/alerts.ts';
import { BARN, BARN_MOST, Boon, EnemyKind, SAP } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { LONGEST_HANDS, fillScreen, resize, settled } from '../ver/filled.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// What each one chooses for themselves and all of them for the shell, at once and with the same key. And where the cards go.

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

describe.concurrent('two things to choose', { timeout: 60_000 }, () => {
  it('the key goes from one to the other, says which, and what was asked for can be changed', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const { world } = await live.play(0);
    const me = world.players.get(0)!;
    // Somebody who never says anything keeps the choice open.
    world.addPlayer(1);
    world.choice = [Boon.DeepBarn, Boon.Well, Boon.Compost];
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    const read = () =>
      page.evaluate(() => {
        const says = (sel: string) => document.querySelector(`${sel}:not([hidden])`)?.textContent ?? null;
        return {
          shell: says('#council')?.replace(/ · \d+ s$/, '') ?? null,
          own: says('#sap') && says('#sapText'),
          open: document.querySelector('#cards:not([hidden])')?.ariaLabel ?? null,
        };
      });
    const press = (key: 'KeyQ' | 'Digit2' | 'Digit3') => page.keyboard.press(key);
    await expect.poll(read).toEqual({ shell: 'Q · Mejora el caparazón', own: 'Elige una mejora', open: null });
    await press('KeyQ');
    await expect
      .poll(read)
      .toEqual({ shell: 'Mejora el caparazón', own: 'Q · Elige una mejora', open: 'Para el caparazón' });
    await press('Digit2');
    await expect.poll(read).toEqual({ shell: 'Pides pozo', own: 'Q · Elige una mejora', open: null });
    expect(me.vote).toBe(Boon.Well);
    await press('KeyQ');
    await expect.poll(read).toEqual({ shell: 'Q · Pides pozo', own: 'Elige una mejora', open: 'Para ti' });
    await press('KeyQ');
    await expect.poll(async () => (await read()).open).toBe('Para el caparazón');
    await press('Digit3');
    await expect.poll(() => me.vote).toBe(Boon.Compost);
    // It ends without having chosen: nothing of it stays behind the results.
    world.hurtBeast(9999);
    await page.waitForSelector('#lobby[open]');
    await expect.poll(read).toEqual({ shell: null, own: `Savia ${SAP.opens[0]}/${SAP.opens[1]}`, open: null });
  });
});

describe.concurrent('the cards', { timeout: 60_000 }, () => {
  it('the cards leave the heart and its warning alone in any window', async ({ expect, live }) => {
    const { page } = live;
    await live.play(0);
    const covered: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1024, 768],
      [1024, 576],
      [844, 390],
      [800, 500],
      [640, 360],
      [390, 844],
    ]) {
      await resize(page, width, height);
      const over = async (): Promise<boolean> =>
        page.evaluate(() => {
          const { view } = window.__ce!;
          const { left, top, right, bottom } = document.querySelector('#cards')!.getBoundingClientRect();
          const a = view.screenToWorld(left, top),
            b = view.screenToWorld(right, bottom);
          // The drawing of the heart: some 40 units wide and 45 tall, with its roots.
          return a.x < 20 && b.x > -20 && a.y < 15 && b.y > -30;
        });
      await settled(page);
      for (const hand of LONGEST_HANDS) {
        await page.evaluate(fillScreen, storeText([BARN, 0, 0], BARN, true), hand);
        if (await over()) covered.push(`${width}x${height} ${hand.key}`);
      }
    }
    expect(covered).toEqual([]);
  });

  it('the cards are the lowest there can be over the crops, however tall the store is', async ({ expect, live }) => {
    const { page } = live;
    await page.evaluate(fillScreen, storeText([BARN_MOST, 0, 0], BARN_MOST, true), LONGEST_HANDS[0]);
    const wrong = [];
    for (const tall of [false, true]) {
      // As with 16 places, in two rows.
      if (tall) await page.addStyleTag({ content: '#beads { height: calc(28 * var(--px)) }' });
      for (const [width, height, most = 125] of [
        // Between what is at both sides they have the least room, and what they say takes more lines. In the larger one it is
        // all the same, half as large again.
        [1920, 1080, 260],
        [1280, 720, 173],
        [1366, 650],
        [1279, 720],
        [1024, 768],
        [1024, 576],
        [853, 480],
        [844, 390],
      ]) {
        await resize(page, width, height);
        const [gap, size] = await page.evaluate(() => {
          const [cards, crops] = ['#cards', '#slots'].map((id) => document.querySelector(id)!.getBoundingClientRect());
          const beside = cards.right <= crops.left;
          return [(beside ? crops.bottom : crops.top) - cards.bottom, cards.height];
        });
        if (gap > 10 || size > most) wrong.push({ width, height, tall, gap, size });
      }
    }
    expect(wrong).toEqual([]);
  });
});
