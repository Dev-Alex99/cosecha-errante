import { ARENA_RX, ARENA_RY, LAST_NIGHT, Leg, Phase, type GameEvent, type Snapshot } from '@ce/shared';
import { RAMPS } from '../art/palette.ts';
import { play } from '../render/clips.ts';
import type { Flash, Light } from '../render/lights.ts';
import type { Act } from './card.ts';
import type { Sky } from './sky.ts';

// Where the journey ends: the mountains that the beast gets to, what is seen and heard there, and what is said of it.

const colour = (hex: string): number => Number.parseInt(hex.slice(1), 16);
const DUST = colour(RAMPS.soil[4]);
const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;

/** Where its four feet stop. */
const FEET = [
  [-183, -198],
  [173, -198],
  [-183, 198],
  [173, 198],
] as const;

/**
 * Its rocks, from the middle of the shell of a beast that has already arrived. `pick`: which of the drawings. The ones
 * that are far behind come first: they say, half a minute before, that the land is changing.
 */
export const CRAGS: readonly (readonly [x: number, y: number, pick: number])[] = [
  [-1180, 262, 2],
  [-960, -196, 2],
  [-790, 250, 2],
  [-640, -188, 1],
  [-520, 286, 1],
  [-455, -178, 2],
  [-392, 268, 0],
  [-376, -120, 1],
  [-296, -196, 0],
  [-262, 276, 1],
  [-400, 120, 2],
  [-90, -214, 2],
  [70, 268, 2],
  [252, -204, 1],
  [300, 262, 0],
  [352, -164, 0],
  [388, 226, 1],
  [560, -150, 1],
  [610, 220, 0],
  [720, -190, 0],
  [800, 250, 2],
];
/** The two that stand on each side of the way out, with a sun cut in them. The furthest one first. */
export const GATE: readonly (readonly [x: number, y: number])[] = [
  [408, -74],
  [404, 172],
];
/** From the feet of one of them to its sun. */
export const CARVED_UP = 58;
export const CARVED: Light = { radius: 70, color: 0xffdf90, night: 0.9, halo: 0.35, up: 0 };

export const PASS_CLIPS = {
  crag: 'pass.crag',
  gate: 'pass.gate',
  lit: 'pass.gateLit',
  eyes: play('pass.eyes'),
} as const;

/** The sun that comes up between the two when the last night ends: seconds until it does, and those it takes. */
export const SUNRISE = {
  from: 0.4,
  lasts: 2,
  at: { x: 480, y: 10 },
  /** At the start and at the end. */
  radius: [120, 1150],
  /** Seconds since it started from which there is too much light to see it, and what it takes to be gone. */
  fades: [2.2, 2.4],
  light: { color: 0xffe2a6, night: 1, halo: 0.42, up: 0 },
  /** Seconds between two petals, and until the last one. */
  petals: 0.05,
  petalsUntil: 6,
  tints: [colour(RAMPS.locustWing[2]), colour(RAMPS.linen[4]), colour(RAMPS.straw[4])],
} as const;
/** Seconds after which the beast sets off again, and those that it takes to get to its usual pace. */
export const ONWARD = { from: 2.3, eases: 1.6 } as const;
/** What there is to see before the window with the results covers it, in ms. */
export const DAWN_LASTS = 5200;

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
  /** Stones come down from the rocks. */
  lastNight: {
    show(fx) {
      fx.jolt(3);
      for (const [x, y] of CRAGS) if (Math.abs(x) < ARENA_RX + 120) fx.puff(x, y - 40, DUST, 5, 34, 90);
    },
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

/** What is said, and for how many seconds. */
export const PASS_NEWS = {
  near: ['El paso está cerca: allí, una última noche', 4],
  byDay: ['¡El paso! La próxima noche es la última', 4],
  byNight: ['¡El paso! Después de esta noche queda la última', 4],
  lastNight: ['¡Última noche! Aguanta hasta el amanecer y ganas', 4],
  won: ['¡Amanece! El paso se abre', 4],
} as const satisfies Record<string, readonly [string, number]>;

/** The last one falls red. */
export const LAST: Sky = { dusk: 0xa85068, night: 0x50346c, body: 0xc4a8d6, seconds: 3 };
/** What it turns into when it ends: the same night, and gold until it is day. */
export const GOLDEN: Sky = { ...LAST, dusk: 0xffb878, seconds: 4 };

/** The one there is over the beast. None of its own until the last night: then it is that of the place it walks through. */
export function skyOf(s: Pick<Snapshot, 'phase' | 'leg'> | null): Sky | null {
  if (s?.leg !== Leg.LastNight) return null;
  return s.phase === Phase.Won ? GOLDEN : LAST;
}

type News = readonly [text: string, seconds: number];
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

const sideOf = ({ x, y }: GameEvent): string => {
  const [across, down] = [x / ARENA_RX, y / ARENA_RY];
  if (Math.abs(across) > Math.abs(down)) return across > 0 ? 'la derecha' : 'la izquierda';
  return down > 0 ? 'abajo' : 'arriba';
};
/** Where they are about to come from, for whoever does not see that edge. With more than two, there is no side to look at. */
export function assaultText(fronts: readonly GameEvent[]): string {
  if (fronts.length > 2) return '¡Vienen por todas partes!';
  return `¡Vienen por ${[...new Set(fronts.map(sideOf))].join(' y por ')}!`;
}
