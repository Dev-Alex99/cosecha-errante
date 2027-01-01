import type { Page } from 'puppeteer-core';
import type { ExpectStatic } from 'vitest';

// Whether what grows in the room, or at the end, leaves what is written free.

/** The points that have grown, and what is written under any of them. Runs in the page. */
export const overText = (): { drawn: number; covered: string[] } => {
  const pen = document.createElement('canvas').getContext('2d')!,
    written: { says: string; left: number; right: number; top: number; bottom: number }[] = [];
  for (const el of document.querySelectorAll(
    '#lobbyText, #difficulty :is(legend, b, small), #guests *, #seeds *, #tale .said :is(b, p, span, small)',
  )) {
    if (!el.checkVisibility()) continue;
    // Over its letters the font leaves some room, where there is nothing to read.
    pen.font = getComputedStyle(el).font;
    for (const node of el.childNodes) {
      const says = node.nodeType === Node.TEXT_NODE ? node.textContent!.trim() : '';
      if (says === '') continue;
      const range = document.createRange(),
        { fontBoundingBoxAscent, actualBoundingBoxAscent } = pen.measureText(says);
      range.selectNodeContents(node);
      for (const { left, right, top, bottom } of range.getClientRects())
        written.push({ says, left, right, top: top + fontBoundingBoxAscent - actualBoundingBoxAscent, bottom });
    }
  }
  const covered = new Set<string>();
  let drawn = 0;
  for (const el of document.querySelectorAll<HTMLCanvasElement>(
    '#lobbyRoots canvas:not(.shade), #tale > canvas:not(.said)',
  )) {
    const box = el.getBoundingClientRect(),
      size = box.width / el.width,
      { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) continue;
      drawn++;
      const x = box.left + ((i >> 2) % el.width) * size,
        y = box.top + Math.floor((i >> 2) / el.width) * size;
      for (const one of written)
        if (x >= one.left && x < one.right && y >= one.top && y < one.bottom) covered.add(one.says);
    }
  }
  return { drawn, covered: [...covered] };
};

/** Until nothing grows any more. */
export async function settled(page: Page, expect: ExpectStatic): Promise<void> {
  let before = 0;
  await expect
    .poll(
      async () => {
        const { drawn } = await page.evaluate(overText),
          still = drawn > 0 && drawn === before;
        before = drawn;
        return still;
      },
      { interval: 400, timeout: 20_000 },
    )
    .toBe(true);
}
