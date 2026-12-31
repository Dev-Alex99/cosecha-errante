import { ARENA_RX, ARENA_RY, LAST_NIGHT, Leg, Phase, TICK_RATE, type GameEvent, type Snapshot } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import type { Flash } from '../render/lights.ts';
import type { Act } from './card.ts';
import { LIES } from './beast.ts';
import { EVENING, type LastSky, type Sky } from './sky.ts';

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
/**
 * Seconds after which the beast sets off again, those that it takes to get to its usual pace, and until when what there is
 * beyond the pass is new.
 */
export const ONWARD = { from: 3.9, eases: 1.6, lasts: 18 } as const;
/** The way down to the village: its steps, and the seconds that the beast takes to set off and to stop. */
export const DOWNHILL = { steps: 3.6, eases: 1.2 } as const;
/** What there is to see before the window with the results covers it, in ms. */
export const DAWN_LASTS = 7000;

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
  /** The light comes in between its rocks, and the journey goes on. */
  opens: {
    show: (fx) => fx.jolt(2),
    clip: null,
    sound: 'passOpens',
  },
  /** Beside the village, which is on the back of another one that lay down there long ago. */
  liesDown: {
    show(fx) {
      fx.jolt(4);
      // All along the edge that touches the ground.
      for (let i = 0; i <= 10; i++) {
        const angle = (0.08 + i * 0.084) * Math.PI;
        fx.puff(Math.cos(angle) * (ARENA_RX + 12), Math.sin(angle) * (ARENA_RY + 30), DUST, 7, 58, -18);
      }
    },
    clip: null,
    after: Math.round(LIES.seconds * 0.8 * TICK_RATE),
    sound: 'lieDown',
    beast: 'sigh',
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

/** Seconds from when everybody wakes up in another land until it is told which one it is. */
export const NEXT = 1.5;
/** Those that it is read that a pass opens: as long as the beast looks at the sun and starts to go down. */
const OPENS = 5;

/** What is said, for how many seconds, and what grows over it in the largest letters. */
export type News = readonly [text: string, seconds?: number, word?: string];
export const PASS_NEWS = {
  near: ['El paso está cerca: allí, una última noche', 4],
  byDay: ['La bestia se detiene: la próxima noche es la última de esta etapa', 4, 'El paso'],
  byNight: ['Después de esta noche queda la última de esta etapa', 4, 'El paso'],
  lastNight: ['Aguanta hasta el amanecer y el paso se abrirá', 4, 'Última noche'],
  /** Of the whole journey. */
  lastOfAll: ['Aguanta hasta el amanecer y ganas', 4, 'Última noche'],
  opens: ['El paso se abre, y la bestia recobra fuerzas', OPENS, '¡Amanece!'],
  village: ['La bestia descansa hasta el anochecer: reconstruye el granero', 5, 'El pueblo'],
  won: ['El último paso se abre', 4, '¡Amanece!'],
} as const satisfies Record<string, News>;

/** The one there is over the beast. None of its own until the last night: then it is that of the place it walks through. `dawns`: the light of the sun is still coming in through the pass. */
export function skyOf(s: Pick<Snapshot, 'phase' | 'leg'> | null, { falls, ends }: LastSky, dawns = false): Sky | null {
  if (dawns) return ends;
  if (s?.leg === Leg.Village) return EVENING.sky;
  if (s?.leg !== Leg.LastNight) return null;
  return s.phase === Phase.Won ? ends : falls;
}

/** What has changed of where the journey is, between two snapshots of a game that is being played. `last`: beyond the next pass there is nothing. */
export function passedBetween(a: Snapshot, b: Snapshot, last = false): { act: Act; news: News } | null {
  if (a.leg === Leg.LastNight && b.leg === Leg.Descent) return { act: pass.opens, news: PASS_NEWS.opens };
  if (a.leg === Leg.Descent && b.leg === Leg.Village) return { act: pass.liesDown, news: PASS_NEWS.village };
  if (a.leg === Leg.Road && b.leg === Leg.Pass)
    return { act: pass.arrive, news: b.night ? PASS_NEWS.byNight : PASS_NEWS.byDay };
  if (a.leg !== Leg.LastNight && b.leg === Leg.LastNight)
    return { act: pass.lastNight, news: last ? PASS_NEWS.lastOfAll : PASS_NEWS.lastNight };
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
