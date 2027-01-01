import { Growth, lineThrough } from './brush.ts';
import { still } from './living.ts';
import { DRY, GOLD, PINK, VINE, flowerOf } from './pieces.ts';

/** In its pixels: how long it is, and how high its picture. style.css knows the first one: `.stalk`. */
const LONG = 150,
  HIGH = 17;

/** What is moved with the mouse or with the arrows: a stalk, green as far as its flower, and dry from there on. */
export function growStalk(slider: HTMLInputElement): void {
  if (slider.parentElement?.className === 'stalk') return;
  const box = document.createElement('span'),
    full = document.createElement('i'),
    flower = document.createElement('u');
  const line = lineThrough([
    [1, 10],
    [LONG * 0.3, 8],
    [LONG * 0.62, 10],
    [LONG - 2, 8],
  ]);
  const green = new Growth(LONG, HIGH).root({ line, wide: [2.3, 1.9], tones: VINE });
  for (let i = 14, k = 0; i < line.length - 8; i += 24, k++)
    green.leaf(line[i][0], line[i][1], k % 2 ? 0.75 : -0.75, 7, VINE);
  full.append(still(green));
  flower.append(still(flowerOf(6, PINK, 6)), still(flowerOf(7, GOLD, 7)));
  box.className = 'stalk';
  slider.replaceWith(box);
  box.append(still(new Growth(LONG, HIGH).root({ line, wide: [1.1, 0.9], tones: DRY })), full, flower, slider);
  const fill = (): void => box.style.setProperty('--v', String(slider.valueAsNumber / Number(slider.max)));
  slider.addEventListener('input', fill);
  fill();
}
