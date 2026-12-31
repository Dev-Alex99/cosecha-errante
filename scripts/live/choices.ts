import { afterAll, beforeAll, describe, it } from 'vitest';
import { Boon, EnemyKind, SAP } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// What each one chooses for themselves and all of them for the shell, at once and with the same key.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

describe.concurrent('two things to choose', { timeout: 60_000 }, () => {
  it('the key goes from one to the other, says which, and what was asked for can be changed', async ({
    expect,
    onTestFinished,
  }) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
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
