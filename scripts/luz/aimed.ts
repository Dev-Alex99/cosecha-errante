import { setTimeout as sleep } from 'node:timers/promises';
import { noGamepad, plugGamepad } from '../ver/gamepad.ts';
import { SIGHT_NAMES, type Sight } from './color.ts';
import { mark } from './measure.ts';
import type { Picture } from './picture.ts';
import type { Visit } from './run.ts';

/** Where the player stands. */
export const AIMS_FROM = { x: 0, y: 40 };
/** Where the stick is pushed, all the way, and how far that is. */
const PUSHED = [
  [0.8, -0.6],
  [-0.8, 0.6],
  [-0.96, -0.28],
  [0.96, 0.28],
] as const;
const FAR = 170;

/** How much the sight of a gamepad differs from the floor, where it does the least. */
export async function aimedAt({
  session,
  picture,
}: Pick<Visit, 'session' | 'picture'>): Promise<Record<Sight, number>> {
  await session.evaluate(noGamepad);
  await session.evaluate(plugGamepad, 'one', 'standard');
  // Its part of the code comes at the pace of the real clock.
  while (!(await session.evaluate(() => document.querySelector('#padFoot') !== null))) await sleep(20);
  const seen: Picture[] = [];
  for (const [dx, dy] of PUSHED) {
    await session.evaluate((x, y) => void (window.fake!.axes = [0, 0, x, y]), dx, dy);
    // Until the camera gets there.
    seen.push(await picture(undefined, 1500));
  }
  const each = PUSHED.map(([dx, dy], i) =>
    mark(seen[i], seen[(i + 1) % PUSHED.length], AIMS_FROM.x + FAR * dx, AIMS_FROM.y + FAR * dy),
  );
  return Object.fromEntries(SIGHT_NAMES.map((sight) => [sight, Math.min(...each.map((one) => one[sight]))])) as Record<
    Sight,
    number
  >;
}
