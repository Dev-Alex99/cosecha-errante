import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { RAMPS, type Ramp } from '../palette.ts';
import { around, burst, wave } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { PLACE, clip } from './beast.ts';

// The head of the beast when nothing more fits in it. It is pleased, and not cross: whoever feeds it has done enough.

/** Its closed mouth, where what it does not want lands, from where it is fed: see `given`. */
const LIPS = { x: PLACE.feet.x + 128, y: PLACE.feet.y + 6 };

/** What falls off its mouth. Nothing until it gets there, which is when its mouth would have shut: see `SWALLOWS`. */
const crumbs = (ramp: Ramp): ClipDrawing => ({
  ticks: [13, 3, 3, 4, 4, 5],
  outline: false,
  body: [null, 0.12, 0.32, 0.54, 0.76, 0.95].map((t) => {
    const on = new Sketch(PLACE.size.width, PLACE.size.height);
    if (t === null) return on;
    return burst(on, LIPS.x, LIPS.y, t, {
      angles: around(7, 0.04),
      reach: 20,
      fall: 62,
      rise: 9,
      size: 3.6,
      ramp: ramp.slice(1),
    });
  }),
});

/** It sees what comes, keeps its mouth shut and starts to lean back. */
const SEES = [
  { dx: 1, dy: -1, lid: 0.15, look: [-0.7, 0.2] },
  { dx: -3, dy: -4, lid: 0.15, look: [-0.6, -0.2] },
  { dx: -7, dy: -7, lid: 0.3, look: [-0.2, -0.4] },
] as const;
/** As far from it as its neck goes, looking elsewhere. Its eye stays open: shut, it would seem to like it. */
const AWAY = { dx: -20, dy: -26, lid: 0.5, look: [0.9, -0.5] } as const;
const SETTLES = [
  { dx: -11, dy: -15, lid: 0.45, look: [1, -0.2] },
  { dx: -4, dy: -6, lid: 0.42, smile: 0.4, look: [1, -0.1] },
  { dx: 0, dy: -3, lid: 0.42, smile: 0.5, look: [1, -0.1] },
] as const;

export default {
  pack: 'day',
  ...PLACE,
  clips: {
    /** Somebody is at its mouth: it keeps it shut and looks at the road, rocking with its steps. */
    calm: clip(
      Array.from({ length: 12 }, (_, i) => ({
        dx: wave(i / 6) * 2 + 1,
        dy: wave(i / 12) * 5 - 3,
        lid: i === 8 ? 1 : i === 9 ? 0.6 : 0.42,
        smile: 0.5,
        look: [1, -0.1] as const,
      })),
      { ticks: 5, loop: true },
    ),
    /** What comes lands on its shut mouth. It throws its head up and back, shakes it twice, and only then is pleased again. */
    refuse: clip([...SEES, AWAY, { ...AWAY, dx: -9 }, AWAY, { ...AWAY, dx: -9 }, AWAY, ...SETTLES], {
      ticks: [4, 5, 6, 4, 3, 3, 3, 4, 5, 5, 5],
    }),
    /** The same for what comes straight after: it has already said no, and only keeps its head away. */
    shun: clip([...SEES, AWAY, { ...AWAY, dy: -24 }, AWAY, ...SETTLES], { ticks: [4, 5, 6, 6, 6, 5, 5, 5, 5] }),
    cornCrumbs: crumbs(RAMPS.corn),
    chiliCrumbs: crumbs(RAMPS.chili),
    pumpkinCrumbs: crumbs(RAMPS.pumpkin),
    onionCrumbs: { ...crumbs(RAMPS.linen), pack: 'onion' },
  },
} satisfies EntityDrawing;
