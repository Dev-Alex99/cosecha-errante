import type { Page } from 'puppeteer-core';

/** Seconds from one press to the next one, and those that each one lasts. */
const APART = 0.14,
  LASTS = 0.02;
/** From when one is let go until the next one, in milliseconds. */
export const BETWEEN = (APART - LASTS) * 1000;

/**
 * Presses that point so many times in a row. Chrome gets them all at once, each one with its own time, so what the page
 * knows of them does not depend on how long this machine takes.
 */
export async function pressAt(page: Page, by: 'mouse' | 'finger', x: number, y: number, times = 1): Promise<void> {
  const chrome = await page.createCDPSession(),
    now = Date.now() / 1000,
    all: Promise<void>[] = [];
  for (let i = 0; i < times; i++) {
    const down = { timestamp: now + i * APART },
      up = { timestamp: down.timestamp + LASTS };
    if (by === 'mouse') {
      const at = { x, y, button: 'left', clickCount: i + 1 } as const;
      all.push(chrome.send('Input.dispatchMouseEvent', { ...at, ...down, type: 'mousePressed' }));
      all.push(chrome.send('Input.dispatchMouseEvent', { ...at, ...up, type: 'mouseReleased' }));
    } else {
      all.push(chrome.send('Input.dispatchTouchEvent', { ...down, type: 'touchStart', touchPoints: [{ x, y }] }));
      all.push(chrome.send('Input.dispatchTouchEvent', { ...up, type: 'touchEnd', touchPoints: [] }));
    }
  }
  await Promise.all(all);
  await chrome.detach();
}
