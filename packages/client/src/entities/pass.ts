import { ARENA_RX, ARENA_RY, LAST_NIGHT, Leg, Phase, type GameEvent, type Snapshot } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import type { Flash } from '../render/lights.ts';
import type { Act } from './card.ts';
import type { LastSky, Sky } from './sky.ts';

// Where the journey ends: the mountains that the beast gets to, what is seen and heard there, and what is said of it.

export const DUST = colour(RAMPS.soil[4]);
const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;

/** Where its four feet stop. */
const FEET = [
  [-183, -198],
  [173, -198],
  [-183, 198],
  [173, 198],
] as const;

/** Seconds until the sun comes up: when the gown of the Queen breaks, in her clip. It is the light that was in it. */
export const SUN_COMES = 1.15;
/** Seconds after which the beast sets off again, and those that it takes to get to its usual pace. */
export const ONWARD = { from: 3.9, eases: 1.6 } as const;
/** What there is to see before the window with the results covers it, in ms. */
export const DAWN_LASTS = 7000;
/** Whoever has just won looks first at who falls, and then at the sun: seconds until they turn. */
export const LOOKS_AT_HER = 2.7;

const flash: Flash = { radius: 90, color: 0xffd9a0, night: 0.6, halo: 0.3, up: 0, seconds: 0.5 };

export const pass = {
  /** The land starts to change. */
  near: { show: null, clip: null, sound: 'nearPass' },
  /** Its four feet stop at once. */
  arrive: {
    show(fx) {
      fx.jolt(3);
      for (const [x, y] of FEET) fx.puff(x, y, DUST, 14, 60, -22);
    },
    clip: null,
    sound: 'arrivePass',
    beast: 'halt',
  },
  /** Stones come down from the rocks, if they are there: see `Pass.rumble`. */
  lastNight: {
    show: (fx) => fx.jolt(3),
    clip: null,
    sound: 'lastNight',
    beast: 'pain',
  },
  /** What the light does to whoever it reaches. It dies as always, and that already sounds. */
  sunned: {
    show(fx, x, y) {
      for (const tint of GOLD) fx.puff(x, y - 6, tint, 3, 34, -70);
      fx.flash(x, y, flash);
    },
    clip: null,
    sound: 'silent',
  },
} as const satisfies Record<string, Act>;

/** Part of the way at which it is said that it is near: about a minute before. */
const NEAR = 0.85;

/** What is said, for how many seconds, and what grows over it in the largest letters. */
export type News = readonly [text: string, seconds?: number, word?: string];
export const PASS_NEWS = {
  near: ['El paso está cerca: allí, una última noche', 4],
  byDay: ['La bestia se detiene: la próxima noche es la última', 4, 'El paso'],
  byNight: ['Después de esta noche queda la última', 4, 'El paso'],
  lastNight: ['Aguanta hasta el amanecer y ganas', 4, 'Última noche'],
  won: ['El paso se abre', 4, '¡Amanece!'],
} as const satisfies Record<string, News>;

/** The one there is over the beast. None of its own until the last night: then it is that of the place it walks through. */
export function skyOf(s: Pick<Snapshot, 'phase' | 'leg'> | null, { falls, ends }: LastSky): Sky | null {
  if (s?.leg !== Leg.LastNight) return null;
  return s.phase === Phase.Won ? ends : falls;
}

/** What has changed of where the journey is, between two snapshots of a game that is being played. */
export function passedBetween(a: Snapshot, b: Snapshot): { act: Act; news: News } | null {
  if (a.leg === Leg.Road && b.leg === Leg.Pass)
    return { act: pass.arrive, news: b.night ? PASS_NEWS.byNight : PASS_NEWS.byDay };
  if (a.leg !== Leg.LastNight && b.leg === Leg.LastNight) return { act: pass.lastNight, news: PASS_NEWS.lastNight };
  if (a.progress < NEAR && b.progress >= NEAR) return { act: pass.near, news: PASS_NEWS.near };
  return null;
}

/** Those who climb over the edge before an assault. */
export const CLIMB: Act = { show: null, clip: 'pass.horde', sound: 'silent' };
/** Along the part of the edge that they will come over, for as long as the warning lasts: where, and how much later. */
export function climbers({ x, y }: GameEvent): { act: Act; x: number; y: number; a: number }[] {
  const middle = Math.atan2(y / ARENA_RY, x / ARENA_RX);
  return [0, 1, -1, 2, -2].map((side, i) => {
    const angle = middle + (side / 2.5) * LAST_NIGHT.width;
    return { act: { ...CLIMB, after: i * 2 }, x: Math.cos(angle) * ARENA_RX, y: Math.sin(angle) * ARENA_RY, a: 0 };
  });
}

export const sideOf = ({ x, y }: GameEvent): string => {
  const [across, down] = [x / ARENA_RX, y / ARENA_RY];
  if (Math.abs(across) > Math.abs(down)) return across > 0 ? 'la derecha' : 'la izquierda';
  return down > 0 ? 'abajo' : 'arriba';
};
/** Where they are about to come from, for whoever does not see that edge. With more than two, there is no side to look at. */
export function assaultText(fronts: readonly GameEvent[]): string {
  if (fronts.length > 2) return '¡Vienen por todas partes!';
  return `¡Vienen por ${[...new Set(fronts.map(sideOf))].join(' y por ')}!`;
}
