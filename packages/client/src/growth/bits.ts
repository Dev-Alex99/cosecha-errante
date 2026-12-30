import { dice } from './brush.ts';
import { isCalm } from './living.ts';

/** Small things that come off something of the interface: petals, drops of sap, splinters. */
export interface Bits {
  colors: readonly string[];
  many: number;
  /** How far they go to each side, up and down, in px. */
  wide: number;
  up: number;
  down: number;
  ms: number;
}

let thrown = 0;

/** From all over that part of the page. They leave nothing behind. */
export function scatter(from: HTMLElement, { colors, many, wide, up, down, ms }: Bits): void {
  if (isCalm()) return;
  const { left, top, width, height } = from.getBoundingClientRect();
  thrown++;
  for (let i = 0; i < many; i++) {
    const roll = (n: number): number => dice(thrown * 31 + i, n);
    const bit = document.createElement('i');
    bit.className = 'bit';
    Object.assign(bit.style, {
      left: `${left + width * roll(0)}px`,
      top: `${top + height * roll(1)}px`,
      background: colors[i % colors.length],
    });
    const x = (roll(2) - 0.5) * 2 * wide,
      rise = -up * (0.4 + 0.6 * roll(3));
    document.body.append(bit);
    bit
      .animate(
        [
          { transform: 'none', easing: 'cubic-bezier(0, 0.6, 0.4, 1)' },
          { transform: `translate(${x * 0.6}px, ${rise}px)`, offset: 0.35, easing: 'cubic-bezier(0.5, 0, 1, 0.8)' },
          { transform: `translate(${x}px, ${down}px) scale(0.5)` },
        ],
        { duration: ms * (0.7 + 0.3 * roll(4)) },
      )
      .addEventListener('finish', () => bit.remove());
  }
}
