import { RAMPS, SIGNS, type Color } from '../palette.ts';
import { film, type Halves } from '../parts.ts';
import type { ClipDrawing } from '../drawing.ts';
import { ARMS, between } from './bust.ts';
import { DIP, FULL, HIT, type Queenly, type Tailored } from './queen.ts';

// How the Queen of the nest makes her gown anew when nobody attacks her, and how the new paper comes off if somebody does.

const { spark } = SIGNS;
const { linen: FRESH } = RAMPS;
/** Paper that has just been chewed is pale: nothing else of her is. */
const pale = (i: number): Color => FRESH[2 + (i % 3)];

export function mendingClips({ blank, queen, scraps }: Tailored) {
  /** Pieces over a pose. For `t` see `scraps`: from 1 to 0 they come to her, and from 0 to 1 they leave. */
  const among = (how: Queenly, t: number, reach: number, thick: number, from = 0): Halves => {
    const { glow, ...rest } = queen(how);
    return { ...rest, glow: glow.add(scraps(blank(), [0, -30], t, reach, thick, from, pale).contour()) };
  };
  const calls: Queenly = { ...FULL, fresh: 1, lean: -0.34, nod: -0.25, jaws: 1, ruff: 1, eyes: spark };
  return {
    mend: film(
      [
        queen({ ...DIP, lean: 0.25, arms: ARMS.guard }),
        // She stands up straight, with her arms shut: she no longer looks at anybody.
        among({ up: 2, lean: -0.05, arms: ARMS.guard, eyes: null, fresh: 0.12 }, 0.8, 84, 5),
        // From her hem upwards, one row after another.
        ...[0.3, 0.46, 0.62, 0.78, 0.92].map((fresh, i) =>
          among(
            {
              fresh,
              up: 3 + i * 0.6,
              full: 0.12 + i * 0.14,
              lit: 0.2 + i * 0.15,
              sway: i % 2 ? 1.5 : -1.5,
              lean: -0.08 - i * 0.03,
              ruff: 0.2 + i * 0.12,
              arms: between(ARMS.folded, ARMS.high, i / 5),
              eyes: null,
            },
            [0.62, 0.4, 0.7, 0.48, 0.3][i],
            88 - i * 6,
            6,
            i * 0.13,
          ),
        ),
        // And calls, so that everybody knows.
        queen({ ...calls, up: 6, arms: ARMS.high }),
        queen({ ...calls, up: 7, lean: -0.4, arms: ARMS.cocked }),
        queen({ fresh: 2, full: 0.4, up: 1, arms: ARMS.ready, jaws: 0.3 }),
        queen({ arms: between(ARMS.ready, ARMS.folded, 0.6) }),
      ],
      { stays: true, ticks: [4, 4, 6, 6, 6, 6, 6, 6, 8, 4, 4] },
    ),
    torn: film(
      [
        among({ ...HIT, fresh: 0.8, lean: -0.7, nod: -0.45, arms: ARMS.high, jaws: 1, eyes: null }, 0.14, 96, 9),
        among({ ...HIT, fresh: 0.3, lean: -0.75, nod: -0.4, arms: ARMS.high, jaws: 1, eyes: null }, 0.36, 104, 9),
        among({ ...HIT, lean: -0.5, nod: -0.1, arms: ARMS.limp, jaws: 0.8, eyes: null }, 0.6, 108, 8),
        among({ flat: 0.5, sway: 5, swing: -3, lean: 0.5, nod: 0.45, arms: ARMS.limp, eyes: null }, 0.84, 108, 8),
        queen({ ...DIP, lean: 0.3, nod: 0.45, arms: ARMS.limp, jaws: 0.5, eyes: null }),
        queen({ flat: 0.2, sway: 2, lean: 0.25, nod: 0.2, arms: ARMS.guard }),
        queen({ lean: 0.1, arms: between(ARMS.guard, ARMS.folded, 0.6) }),
      ],
      { stays: true, ticks: [3, 4, 5, 6, 8, 6, 4] },
    ),
  } satisfies Record<string, ClipDrawing>;
}
