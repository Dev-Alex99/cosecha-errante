import type { Page } from 'puppeteer-core';

/** What can be pressed in what is open and a fingertip, of 44 px, would not find: how wide and high it is for a finger. */
export const tooSmall = (page: Page, box: string): Promise<string[]> =>
  page.$eval(box, (all) =>
    [...all.querySelectorAll<HTMLElement>('button, a[href], label, input:not([type=radio])')]
      .filter((el) => el.checkVisibility({ visibilityProperty: true }))
      .flatMap((el) => {
        el.scrollIntoView({ block: 'nearest' });
        const { left, top, width, height } = el.getBoundingClientRect();
        const finds = (dx: number, dy: number): number => {
          let found = 0;
          for (let i = -40; i <= 40; i++) {
            const at = document.elementFromPoint(left + width / 2 + i * dx, top + height / 2 + i * dy);
            if (at && el.contains(at)) found++;
          }
          return found;
        };
        const [wide, high] = [finds(1, 0), finds(0, 1)];
        // Two that touch share a pixel.
        return wide < 43 || high < 43 ? [`${el.id || el.textContent.trim()} ${wide}x${high}`] : [];
      }),
  );
