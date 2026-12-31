import { BED_PLOTS, LANTERNS, PLOTS, Stage, sec } from '../../config.ts';
import { Leg, NO_OWNER, Phase, type Enemy } from '../../entities.ts';
import { isWithin } from '../../hypot.ts';
import { angleDiff } from '../../movement.ts';
import type { World } from '../../world.ts';
import type { ShotDef } from '../defs.ts';
import { Shot } from '../ids.ts';

// The ice that the White Hunger leaves behind: on the beds, on the lanterns and in the store. What melts each one is here
// too, and all of it goes away with her.

export const FROST = {
  /** From its middle to its sides: a whole bed, and a step more around it. */
  rx: 46,
  ry: 23,
  /** Ticks that the ground whitens before it freezes: what there is to harvest a bed, or to cut her breath short. */
  warns: sec(1.9),
  damage: 14,
} as const;

/** Of the store. */
export const LARDER = {
  /** Of what can be used, the part that each breath takes, and the units that it never touches. */
  part: 0.5,
  leaves: 3,
  /** Units that the warmth of the beast lets out with each one that it eats, and ticks until one melts by itself. */
  warms: 2,
  melts: sec(7),
} as const;

export const isInFrost = (at: { x: number; y: number }, x: number, y: number): boolean =>
  ((at.x - x) / FROST.rx) ** 2 + ((at.y - y) / FROST.ry) ** 2 < 1;

const isAlive = ({ leg, phase }: World): boolean => leg === Leg.LastNight && phase === Phase.Playing;

/** The ground that her breath is about to reach. */
export const frost: ShotDef = {
  predicted: false,
  land(w, { x, y, damage }) {
    if (!isAlive(w)) return;
    for (let i = 0; i < w.plots.length; i++) if (isInFrost(PLOTS[i], x, y)) w.plots[i].frozen = true;
    for (const p of w.players.values()) if (isInFrost(p.mover, x, y)) w.hurtPlayer(p, damage);
  },
};
export function callFrost(w: World, { x, y }: { x: number; y: number }): void {
  const { warns: life, damage } = FROST;
  w.launch({ kind: Shot.Frost, owner: NO_OWNER, x, y, vx: 0, vy: 0, life, damage, hits: 1 });
}
/** Somebody has cut her breath short: what was on its way does not come. */
export function callOff(w: World): void {
  if (w.projectiles.some(({ kind }) => kind === Shot.Frost))
    w.projectiles = w.projectiles.filter(({ kind }) => kind !== Shot.Frost);
}

/** The middle of the bed with the most to freeze, or null: what is ripe counts for twice as much, and the nearest one of those alike. */
export function lushest(w: World, x: number, y: number): { x: number; y: number } | null {
  let best = null,
    most = 0;
  for (let bed = 0; bed < w.plots.length; bed += BED_PLOTS) {
    const middle = PLOTS[bed + 1];
    let worth = 0;
    for (let i = bed; i < bed + BED_PLOTS; i++) {
      const { stage, frozen } = w.plots[i];
      if (!frozen && stage !== Stage.Empty) worth += stage >= Stage.Ripe ? 2 : 1;
    }
    if (worth === 0 || w.projectiles.some((s) => s.kind === Shot.Frost && isInFrost(middle, s.x, s.y))) continue;
    // Less than what one plant is worth: distance only decides between those alike.
    worth += 1 - (Math.abs(middle.x - x) + Math.abs(middle.y - y)) / 1200;
    if (worth > most) [most, best] = [worth, middle];
  }
  return best;
}

/** She blows on what is that close. */
export function freezeAround(w: World, { x, y }: Enemy, reach: number): void {
  for (let i = 0; i < w.plots.length; i++)
    if (isWithin(PLOTS[i].x - x, PLOTS[i].y - y, reach)) w.plots[i].frozen = true;
}

/** The crop of which there is the most, or -1. The first one of those alike. */
const mostOf = (units: readonly number[]): number => {
  const most = Math.max(...units);
  return most > 0 ? units.indexOf(most) : -1;
};

/** Always from what there is the most of, so that something of each crop is left. */
export function freezeStore(w: World): void {
  let units = 0;
  for (const n of w.stock) units += n;
  for (let left = Math.min(Math.ceil(units * LARDER.part), units - LARDER.leaves); left > 0; left--) {
    const crop = mostOf(w.stock);
    w.stock[crop]--;
    w.iced[crop]++;
  }
}
/** That many units can be used again. */
export function thawStore(w: World, units: number): void {
  for (let i = 0; i < units; i++) {
    const crop = mostOf(w.iced);
    if (crop < 0) return;
    w.iced[crop]--;
    w.stock[crop]++;
  }
}

/** A flame from there melts the ice of what is ahead, and lights the lanterns that she has put out. */
export function warm(w: World, x: number, y: number, aim: number, reach: number, halfAngle: number): void {
  const isWarm = (at: { x: number; y: number }): boolean =>
    isWithin(at.x - x, at.y - y, reach) &&
    (isWithin(at.x - x, at.y - y, 14) || Math.abs(angleDiff(Math.atan2(at.y - y, at.x - x), aim)) < halfAngle);
  for (let i = 0; i < w.plots.length; i++) if (w.plots[i].frozen && isWarm(PLOTS[i])) w.plots[i].frozen = false;
  if (w.dimmed.some((i) => isWarm(LANTERNS[i]))) w.dimmed = w.dimmed.filter((i) => !isWarm(LANTERNS[i]));
}

/** Nothing of hers is left. */
export function thawAll(w: World): void {
  callOff(w);
  thawStore(w, Infinity);
  w.dimmed = [];
  for (const plot of w.plots) plot.frozen = false;
}
