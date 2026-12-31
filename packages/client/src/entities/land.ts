import { LANTERNS, PLOTS, TICK_RATE } from '@ce/shared';
import type { ClipName, StartClip } from '../art/atlas.ts';
import { play, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import { RAMPS } from '../art/palette.ts';
import type { Act } from './card.ts';

// What there is on the shell and around it that nobody plays with.

const DUST = Number.parseInt(RAMPS.soil[4].slice(1), 16);

/**
 * A bed that opens with the team, in ticks since it starts to: how long the path to it takes to be trodden, when the earth
 * of each of its plots starts to break, when and where, from its middle, something comes up around it, and when there is
 * nothing left to see.
 */
export const BED = {
  trail: 12,
  breaks: 'land.opens',
  after: [6, 11, 16],
  hem: 'land.hem',
  hems: [
    { x: -41, y: 9, after: 22 },
    { x: 42, y: -5, after: 27 },
  ],
  lasts: 37,
} as const satisfies { breaks: ClipName; hem: ClipName; [part: string]: unknown };
/** Ticks between one bed and the next, when several open. */
export const BED_EVERY = 9;
/** Said once they are open: before, the words would be on top of them. */
export const BED_NEWS = '¡Más manos, más huerto!';
/** When nobody has come: it is what the team has chosen. */
export const EXTRA_BED_NEWS = '¡Un bancal más!';
/** The shell gives way: what each bed adds to its drawing. */
export const BED_OPENS: Act = {
  show(fx, x, y) {
    fx.jolt(1.5);
    for (const dx of [-24, 0, 24]) fx.puff(x + dx, y + 4, DUST, 5, 26, -14);
  },
  // `Farm` draws it: it is part of the plots.
  clip: null,
  sound: 'bed',
};

export const SOIL = { dry: 'land.dry', wet: 'land.wet' } as const satisfies Record<string, ClipName>;
/** They pass by. */
export const LANDSCAPE = ['land.tree', 'land.tree', 'land.boulder'] as const satisfies readonly StartClip[];

/** The clumps of flowers of a content beast: while they open or shut, and once they are open. */
export const FLOWERS = [
  [play('bloom.white'), play('bloom.whiteSway')],
  [play('bloom.pink'), play('bloom.pinkSway')],
  [play('bloom.gold'), play('bloom.goldSway')],
] as const satisfies readonly (readonly [opening: Clip, open: Clip])[];
/**
 * The forest that comes back with the last Queen: ticks from the false dawn until it comes out of the heart, with the light
 * already on the shell, units per second that it goes, and ticks that each plant is a sprout once it has got there, and what flies off its
 * edge in each frame.
 */
export const FOREST = { from: 30, speed: 190, sprouts: 14, lifts: 'forest.petal', petals: 4 } as const;
const FAR = PLOTS.map(({ x, y }) => Math.hypot(x, y));
/** When it gets to that plot. */
export const forestAt = (plot: number): number => FOREST.from + (FAR[plot] / FOREST.speed) * TICK_RATE;
/** Ticks since it got there, if it is already that far from the heart. Less than 0 if it has not. */
export const sproutedAt = (plot: number, reach: number): number => ((reach - FAR[plot]) / FOREST.speed) * TICK_RATE;
/** Over each plant that is growing meanwhile. */
export const VIGOR = play('bloom.vigor');

interface Lantern {
  clips: Readonly<Record<'out' | 'lit', Clip>>;
  light: Light;
  /** In the order in which they are lit, from the mouth of the beast backwards. */
  places: readonly { x: number; y: number }[];
}
export const lantern: Lantern = {
  clips: { out: play('land.lantern'), lit: play('land.lit') },
  light: { radius: 60, color: 0xffcd90, night: 0.75, halo: 0, up: 14 },
  places: LANTERNS,
};

/** The water that comes up by itself at a plant next to the one that somebody waters. */
export const spill: Act = { show: null, clip: 'works.spring', sound: 'spill' };

/** Under what grows with compost. */
export const RICH = play('works.rich');
