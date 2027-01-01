import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import type { Session } from '../ver/session.ts';

/** Who holds what is down while the frames are measured, and lets go of it at the end. */
export interface HandsDown {
  down: () => Promise<void>;
  up: () => Promise<void>;
}

/** How long the buttons may take to come, in ms: they are downloaded with the first finger. */
const COMES = 15_000;

/** A thumb walks and the other one drags the sling, which are those that change something in each frame. */
export const fingersOn = (page: Page, session: Session): HandsDown => ({
  async down() {
    for (const limit = performance.now() + COMES; (await page.$('#touch')) === null; await sleep(10)) {
      if (performance.now() > limit) throw new Error('los botones de la pantalla no llegan');
      // The first one asks for them, and with another they are seen.
      await page.evaluate(() =>
        document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })),
      );
      await session.advance(20);
    }
    await page.evaluate(() => {
      const put = (pointerId: number, on: string, x: number, y: number): void => {
        const at = (type: string, clientX: number, clientY: number): void =>
          void document
            .querySelector(on)!
            .dispatchEvent(
              new PointerEvent(type, { pointerType: 'touch', pointerId, clientX, clientY, bubbles: true }),
            );
        at('pointerdown', x, y);
        at('pointermove', x + 30, y - 30);
      };
      put(11, '#stage', 100, 200);
      put(12, '[data-zone=fire]', innerWidth - 100, 200);
    });
    await session.advance(100);
    if ((await page.$$('.stick.on, .held[data-zone=fire]')).length !== 2) throw new Error('los dedos no hacen nada');
  },
  /** Whoever moves a mouse puts the buttons away. */
  async up() {
    await page.mouse.move(5, 5);
    await page.mouse.move(9, 9);
    await session.advance(100);
    if ((await page.$('.touch')) !== null) throw new Error('los botones de la pantalla no se van con el ratón');
  },
});
