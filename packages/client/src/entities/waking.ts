import { CROPS, Ev, PLOTS, Stage, TICK_RATE, Upgrade, computeStats, type GameEvent, type PlotView } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import type { Flash } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';
import type { Act } from './card.ts';

// A plant that is about to wake up: a scene that grows until it does, or until somebody pulls it out. What each crop does
// is in its card. The rules say how long it takes, and everything here goes by what is left.

/** How much longer it takes for whoever has patience. */
const PATIENCE = computeStats([Upgrade.Patience]).patience;

/** Ticks until that plant wakes up. Infinity if it is not restless, or while it is under the ice or it waits. */
export const ticksLeft = ({ stage, crop, progress, patient, frozen, waits }: PlotView): number =>
  stage === Stage.Restless && !frozen && !waits
    ? (1 - progress) * CROPS[crop].restless * (patient ? PATIENCE : 1)
    : Infinity;

/** Ticks that it takes to gather strength: the time in which everything goes back to it. */
export const BREATH = 0.7 * TICK_RATE;

/** What it does, by how long it has left: each one from that many ticks on, until the next. */
const ACTS = [
  ['gathers', BREATH],
  ['bursts', 2.2 * TICK_RATE],
  ['rises', 4.1 * TICK_RATE],
  ['restless', Infinity],
] as const;
/** `gathers`: it takes the breath with which it comes out. */
export type WakingAct = (typeof ACTS)[number][0];
export function actOf(left: number): WakingAct {
  for (const [act, from] of ACTS) if (left < from) return act;
  return 'restless';
}

/** The beats that shake the ground, in seconds before it wakes up. Each one comes sooner, and then the ground is still. */
export const BEATS = [9, 8, 7, 6, 5, 4.1, 3.3, 2.6, 2.2, 1.8, 1.4, 1.05].map((seconds) => seconds * TICK_RATE);
/** How many of them have gone by. */
export function beatsGone(left: number): number {
  let gone = 0;
  while (gone < BEATS.length && left <= BEATS[gone]) gone++;
  return gone;
}

/** How far it has gone, from 0 to 1. The one that has more time stays longer at the start, and all of them end the same. */
export const urgency = (left: number): number => Math.max(0, Math.min(1, 1 - left / (6 * TICK_RATE)));

/** Seconds that are left, as petals. */
export const petalsOf = (left: number): number => Math.max(0, Math.ceil(left / TICK_RATE - 0.05));

/** Ticks by which another plant must win to take the lead: less than that nobody sees, and what the news say is rounded. */
const CLEARLY = 10;

/**
 * The plot whose plant wakes up first, or -1. What is seen and what is heard both ask here. `kept`: the one that was in the
 * lead, which stays there while no other clearly wins. Two that wake up together would take it from each other all the time.
 */
export function mostUrgent(plots: readonly PlotView[], kept = -1): number {
  let first = -1,
    least = Infinity;
  for (let i = 0; i < plots.length; i++) {
    const left = ticksLeft(plots[i]);
    if (left >= least) continue;
    first = i;
    least = left;
  }
  const still = kept in plots ? ticksLeft(plots[kept]) : Infinity;
  return still < Infinity && still <= least + CLEARLY ? kept : first;
}

/** Whoever makes the sounds of the plant of a plot: a number that neither an enemy nor an input has. */
export const wakerOf = (plot: number): number => -1e9 - plot;

/**
 * The beat of the ground, while it does each thing. The last one is its breath, which ends when it wakes up. At the start
 * the call of its crop is enough: with four players there is almost always some plant like that.
 */
export const BEAT_SOUNDS: Readonly<Record<WakingAct, Cue>> = {
  restless: 'silent',
  rises: 'wakingRise',
  bursts: 'wakingLast',
  gathers: 'wakingGather',
};

/** What all of them have in the ground and over them. */
export const WAKING = {
  cracks: 'waking.cracks',
  wave: 'waking.wave',
  root: 'waking.root',
  tip: 'waking.tip',
  dial: 'waking.dial',
  patientDial: 'waking.patientDial',
  arrow: 'waking.arrow',
  petal: 'waking.petal',
  /** What whoever has got there just in time reads. */
  cheer: 'waking.cheer',
} as const satisfies Record<string, ClipName>;

/** Its last moment, in ticks: whoever pulls it out by then has been very close. */
const LAST_MOMENT = 1.8 * TICK_RATE;

const RELIEF: Flash = { radius: 60, color: 0xd8f08a, night: 0.8, halo: 0.3, up: 4, seconds: 0.45 };
const TRIUMPH: Flash = { radius: 120, color: 0xffe9a0, night: 1, halo: 0.55, up: 4, seconds: 0.6 };
/** Besides the harvest: what was going to wake up goes back to sleep. */
export const SAVED: Act = {
  show: (fx, x, y) => fx.sudden(x, y, RELIEF),
  clip: 'waking.saved',
  ring: 'waking.savedRing',
  sound: 'saved',
};
export const JUST_IN_TIME: Act = {
  show(fx, x, y) {
    fx.jolt(2);
    fx.sudden(x, y, TRIUMPH);
  },
  clip: 'waking.justInTime',
  ring: 'waking.justInTimeRing',
  sound: 'justInTime',
};

/** What is seen of a harvest besides what is seen of any other. `plots`: as they were right before it. */
export function rescueOf(plots: readonly PlotView[], { type, x, y }: GameEvent): Act | null {
  if (type !== Ev.Harvest) return null;
  const plot = plots[PLOTS.findIndex((place) => place.x === x && place.y === y)];
  const left = plot ? ticksLeft(plot) : Infinity;
  if (left === Infinity) return null;
  return left <= LAST_MOMENT ? JUST_IN_TIME : SAVED;
}
