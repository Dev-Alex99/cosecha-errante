import { SPECKLED, trio, twine } from './climber.ts';
import { INK } from './palette.ts';
import { Sketch } from './sketch.ts';

/** A stalk thrown straight ahead, `long` pixels, with a noose where it ends. `slack`: how much it hangs, from 0 when it is taut. */
export function lash(long: number, slack: number): Sketch {
  const on = new Sketch(long + 40, 60), y = 32;
  const way = [[4, y], [4 + long * 0.33, y - slack * 9], [4 + long * 0.66, y + slack * 9], [4 + long, y]] as const;
  twine(on, way, 1.7, Math.round(long / 13), 0, SPECKLED);
  for (const t of [0.2, 0.5, 0.78]) trio(on, 4 + long * t, y - 3 + (t === 0.5 ? 6 : 0), 2.4, t);
  const x = 4 + long;
  twine(on, [[x, y], [x + 4, y - 11], [x + 20, y - 11], [x + 24, y]], 1.5, 3, 0, SPECKLED);
  twine(on, [[x, y], [x + 4, y + 11], [x + 20, y + 11], [x + 24, y]], 1.5, 3, 0, SPECKLED);
  void INK;
  return on;
}
