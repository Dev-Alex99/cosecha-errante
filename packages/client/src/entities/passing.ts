import { ARENA_RX, ARENA_RY, LAST_NIGHT, Leg, PLOTS, Stage, type GameEvent, type Snapshot } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import type { Side } from '../edges.ts';
import type { Flash } from '../render/lights.ts';
import type { Act } from './card.ts';
import { FOREST, forestAt } from './land.ts';
import { DUST, FALSE_NEWS, RESTS_NEWS, type News } from './pass.ts';

// What is seen and heard at a pass, and what is said of it. It arrives with its own part of the code: nobody gets there
// in the first seconds.

const GOLD = [colour(RAMPS.straw[3]), colour(RAMPS.straw[4]), colour(RAMPS.fire[2])] as const;

/** Where its four feet stop. */
const FEET = [
  [-183, -198],
  [173, -198],
  [-183, 198],
  [173, 198],
] as const;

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
      for (let angle = 0.25; angle < 3; angle += 0.26)
        fx.puff(Math.cos(angle) * 312, Math.sin(angle) * 202, DUST, 7, 58, -18);
    },
    clip: null,
    // When its weight falls, near the end of what `RESTS` says that it takes.
    after: 26,
    sound: 'lieDown',
    beast: 'sigh',
  },
  /** The forest that comes with her comes out of the heart. */
  forest: { show: null, clip: null, sound: 'forestGrows', after: FOREST.from },
  /** Of one plot, when the forest gets to it. */
  sprouts: { show: null, clip: 'event.plant', sound: 'plant' },
  /** The light goes out: somebody has got in front of the sun. */
  darkens: {
    show: (fx) => fx.jolt(5),
    clip: null,
    sound: 'sunShuts',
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

/** Those that it is read that a pass opens: as long as the beast looks at the sun and starts to go down. */
const OPENS = 5;

export const PASS_NEWS = {
  near: ['El paso está cerca: allí, una última noche', 4],
  byDay: ['La bestia se detiene: la próxima noche es la última de esta etapa', 4, 'El paso'],
  byNight: ['Después de esta noche queda la última de esta etapa', 4, 'El paso'],
  lastNight: ['Aguanta hasta el amanecer y el paso se abrirá', 4, 'Última noche'],
  /** Of the whole journey. */
  lastOfAll: ['Aguanta hasta el amanecer y ganas', 4, 'Última noche'],
  opens: ['El paso se abre, y la bestia recobra fuerzas', OPENS, '¡Amanece!'],
  village: RESTS_NEWS,
  /** When the light of the last false dawn goes out. */
  shut: ['Algo ha tapado el sol', 2.2],
  dawns: FALSE_NEWS,
} as const satisfies Record<string, News>;

/** What has changed of where the journey is, between two snapshots of a game that is being played. `last`: beyond the next pass there is nothing. */
export function passedBetween(a: Snapshot, b: Snapshot, last = false): { act: Act; news: News } | null {
  if (a.leg === Leg.LastNight && b.leg === Leg.Descent) return { act: pass.opens, news: PASS_NEWS.opens };
  // As if it was over: it is not, but nobody knows yet.
  if (a.leg === Leg.LastNight && b.leg === Leg.Return) return { act: pass.opens, news: PASS_NEWS.dawns };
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
/** What grows when the false dawn comes, one plot after another: `Farm` draws each one when it is heard. */
export function sproutsBetween(a: Snapshot, b: Snapshot): { act: Act; x: number; y: number; a: number }[] {
  return b.plots.flatMap(({ stage, crop }, i) =>
    stage === Stage.Growing && (a.plots[i]?.stage ?? Stage.Empty) < stage
      ? [{ act: { ...pass.sprouts, after: forestAt(i) }, x: PLOTS[i].x, y: PLOTS[i].y, a: crop }]
      : [],
  );
}
/** Along the part of the edge that they will come over, for as long as the warning lasts: where, and how much later. */
export function climbers({ x, y }: GameEvent): { act: Act; x: number; y: number; a: number }[] {
  const middle = Math.atan2(y / ARENA_RY, x / ARENA_RX);
  return [0, 1, -1, 2, -2].map((side, i) => {
    const angle = middle + (side / 2.5) * LAST_NIGHT.width;
    return { act: { ...CLIMB, after: i * 2 }, x: Math.cos(angle) * ARENA_RX, y: Math.sin(angle) * ARENA_RY, a: 0 };
  });
}

export const edgeOf = ({ x, y }: Pick<GameEvent, 'x' | 'y'>): Side => {
  const [across, down] = [x / ARENA_RX, y / ARENA_RY];
  if (Math.abs(across) > Math.abs(down)) return across > 0 ? 'right' : 'left';
  return down > 0 ? 'down' : 'up';
};
const SIDES: Readonly<Record<Side, string>> = {
  left: 'la izquierda',
  right: 'la derecha',
  up: 'arriba',
  down: 'abajo',
};
export const sideOf = (at: Pick<GameEvent, 'x' | 'y'>): string => SIDES[edgeOf(at)];
/** Where they are about to come from, for whoever does not see that edge. With more than two, there is no side to look at. */
export function assaultText(fronts: readonly GameEvent[]): string {
  if (fronts.length > 2) return '¡Vienen por todas partes!';
  return `¡Vienen por ${[...new Set(fronts.map(sideOf))].join(' y por ')}!`;
}
