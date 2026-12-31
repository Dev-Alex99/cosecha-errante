import { sec } from '../../config.ts';
import type { AwakenedDef, ShotDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { COMMON, LOOSE, type Common, type Loose } from './states.ts';

/**
 * It shuts itself up and bursts out crying: a blow around it, and what it has cried stays there for a while and hurts
 * whoever stands in it `every` so many ticks. `tramples` and `soaks`: the same, to parasites and bosses.
 */
export const SOB = {
  /** What its blow is called in `Ev.Slam`. */
  slam: 3,
  from: 34,
  warning: 22,
  radius: 40,
  /** Half of what it leaves on the ground. */
  rx: 40,
  ry: 26,
  tramples: 24,
  rests: sec(2.6),
  lasts: sec(2.5),
  every: 15,
  damage: 5,
  soaks: 6,
} as const;

interface Point {
  x: number;
  y: number;
}
export const isInSob = (s: Point, at: Point, margin = 0): boolean =>
  ((at.x - s.x) / (SOB.rx + margin)) ** 2 + ((at.y - s.y) / (SOB.ry + margin)) ** 2 < 1;

export const sob: ShotDef = {
  predicted: false,
  stays(w, s) {
    if (s.life % SOB.every !== 0) return;
    for (const p of w.players.values()) if (isInSob(s, p.mover)) w.hurtPlayer(p, s.damage);
    for (const e of w.targets()) {
      const { family } = w.defOf(e);
      if ((family === 'parasite' || family === 'boss') && isInSob(s, e)) w.trample(e, SOB.soaks, 0, 0, 0);
    }
  },
};

export const awakenedOnion: AwakenedDef<Common | Loose> = {
  family: 'awakened',
  name: 'Cebolla despierta',
  states: { ...COMMON, warn: { ticks: SOB.warning }, ...LOOSE },
  hp: 90,
  layers: 5,
  speed: 36,
  radius: 10,
  damage: 14,
  flies: false,
  crop: Crop.Onion,
};
