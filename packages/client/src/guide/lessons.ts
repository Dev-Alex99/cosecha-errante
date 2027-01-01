import {
  BEAST,
  CROPS,
  Crop,
  Deed,
  ENEMIES,
  EnemyKind,
  Ev,
  MOUTH,
  PLOTS,
  Phase,
  Stage,
  canThrow,
  isAtMouth,
  roomIn,
  type CropKind,
  type EnemyView,
  type PlayerView,
  type Seeds,
  type Snapshot,
} from '@ce/shared';
import { ENEMY_CARDS } from '../entities/index.ts';
import type { Action } from '../input.ts';
import type { LessonName } from './names.ts';

// What the beast asks of whoever plays for the first time, in its own voice: what it is, where it is done and when it is
// known. It goes by what the screen already knows, and changes nothing of the game.

export interface Place {
  readonly x: number;
  readonly y: number;
}

/** What there is when it is decided what to say. */
export interface Now {
  s: Snapshot;
  me: PlayerView;
  /** Where this player is, as they see it. */
  x: number;
  y: number;
  /** In the hand, and those of this journey, by their key. */
  crop: number;
  seeds: Seeds;
  /** Units that the store holds. */
  barn: number;
  /** Something else is being read over the game: the cards. */
  covered: boolean;
  /** The camera is on its way, or the largest letters are in the middle: nothing new is said until then. */
  waits: boolean;
  /** From how far of its mouth they can feed it there, for whoever throws the food: see `canThrow` (farm.ts). */
  mouthReach?: number;
  /** Where that lesson is being done, if it is the one that was already said. */
  kept: Place | null;
  /** Whether this player already knows that. */
  knows: (name: LessonName) => boolean;
}
/** What has just happened, since the snapshot before. */
export interface Then extends Now {
  before: Snapshot;
  /** What this player has started to do, or none. */
  did: Deed;
  /** What they did last, now or before. */
  last: Deed;
  /** Whether it was being asked for. */
  asked: boolean;
}

/** `walk`: the four of them. A number: the one that takes that crop, from 0. */
export type Press = Action | 'walk' | number;
export interface Said {
  press: Press | null;
  text: string;
}

export interface Lesson {
  /** Where, or null while there is no occasion for it. */
  at: (now: Now) => Place | null;
  say: (now: Now) => Said;
  /** From how far of that place it is done, and how high over it what is said has to be. In units. */
  reach: number;
  up: number;
  /** Half the width of what is marked there, in units. */
  wide: number;
  /** Whether it has been done, once more. It counts also for whoever does it before being asked. */
  done: (then: Then) => boolean;
  /** How many times until it is known: once, if it does not say. */
  times?: number;
  /** It is only something to know: seconds that it takes to read it. It is said over whoever plays. */
  reads?: number;
  /** It is about a danger, which does not take it away. */
  brave?: true;
  /** It warns of something that comes or that has a price, instead of asking for it. */
  warns?: true;
  /** What it names goes from one place to another: no root can follow it. */
  moves?: true;
}

const far = (a: Place, x: number, y: number): number => Math.hypot(a.x - x, a.y - y);
/** Of two that are nearly as close, the one that was already being said. */
const KEEPS = 14;
function nearest<T extends Place>(all: Iterable<T>, { x, y, kept }: Now, within = Infinity): T | null {
  let best: T | null = null,
    least = within;
  for (const one of all) {
    const d = far(one, x, y) - (kept && kept.x === one.x && kept.y === one.y ? KEEPS : 0);
    if (d < least) [best, least] = [one, d];
  }
  return best;
}

/** Somebody else gets there before. Everybody starts in the same place: then, whoever came in first. */
const isTaken = ({ s, me, x, y }: Now, at: Place): boolean =>
  s.players.some(
    (p) => p.id !== me.id && !p.absent && !p.downed && far(at, p.x, p.y) - far(at, x, y) < (p.id < me.id ? 1 : -1),
  );

/** The closest plot like that, which nobody else is at. */
const plot = (now: Now, ...stages: number[]): Place | null =>
  nearest(
    PLOTS.filter((at, i) => {
      const one = now.s.plots[i];
      return one && !one.frozen && stages.includes(one.stage) && !isTaken(now, at);
    }),
    now,
  );

const isPest = ({ kind }: EnemyView): boolean => !['nest', 'boss'].includes(ENEMIES[kind].family);
/** How far an enemy is somebody's business. */
const CLOSE = 220;
export const pests = ({ enemies }: Snapshot): EnemyView[] => [...enemies.values()].filter(isPest);

/** Those that open a nest: see `nest` (content/enemies/). */
const OPENERS: readonly number[] = [Crop.Chili, Crop.Pumpkin];
const has = ({ s }: Now, crop: number): boolean => s.stock[crop] > 0;
const keyOf = ({ seeds }: Now, crop: number): number => seeds.findIndex((one) => one === crop);
const nameOf = (crop: number): string => CROPS[crop].name.toLowerCase();
/** Of those, one that there is: the one in the hand, if it can be. */
const pick = <C extends number>(now: Now, crops: readonly C[]): C | undefined =>
  crops.find((crop) => crop === now.crop && has(now, crop)) ?? crops.find((crop) => has(now, crop));
/** The food that gives the most units, so that the first thing it eats is not the only one of its kind. */
const meal = (now: Now): CropKind | undefined =>
  pick(
    now,
    now.seeds.toSorted((a, b) => now.s.stock[b] - now.s.stock[a]),
  );

/** Whether there is something to give it, and it still wants it. */
const eats = (now: Now): boolean => meal(now) !== undefined && now.s.food < BEAST.foodMax - 5;
/** At its mouth, or on the way there. */
function asks(now: Now, near: string, away: string): Said {
  const crop = meal(now)!;
  const { s, x, y, mouthReach = 0 } = now;
  if (!isAtMouth(x, y) && !canThrow(s, x, y, crop, { mouthReach })) return { press: 'walk', text: away };
  if (crop !== now.crop) return { press: keyOf(now, crop), text: `Elige ${nameOf(crop)} para mí` };
  return { press: 'interact', text: near.replace('%', nameOf(crop)) };
}

const fires = ({ did }: Then): boolean => did === Deed.Fire || did === Deed.Use;
const HEART: Place = { x: 0, y: 0 };
/** Food under which it asks for more, and up to which it goes on asking. */
const HUNGRY = BEAST.contentUntil,
  SATED = BEAST.wellFed;

/** Part of the day from which the night is near. */
const DUSK = 0.6;

const isLoose = ({ kind, state }: EnemyView): boolean =>
  ENEMIES[kind].family === 'awakened' && !ENEMY_CARDS[kind].alarms?.[state];
const nests = ({ s }: Now): EnemyView[] =>
  [...s.enemies.values()].filter(({ kind, state }) => kind === EnemyKind.Nest && state === 'shut');
/** The store has no room, and something waits for it on the ground. */
const overflows = ({ s, barn }: Now): boolean => roomIn(s.stock, barn) === 0 && s.pickups.size > 0;

export const TEACHES: Readonly<Record<LessonName, Lesson>> = {
  feed: {
    at: (now) => (eats(now) && !isTaken(now, MOUTH) ? MOUTH : null),
    say: (now) => asks(now, 'Dame %, que tengo hambre', 'Acércate, que tengo hambre'),
    reach: MOUTH.r - 8,
    up: 34,
    wide: 26,
    done: ({ did }) => did === Deed.Feed,
    times: 3,
  },
  plant: {
    at: (now) => plot(now, Stage.Empty),
    say: ({ crop }) => ({ press: 'interact', text: `Planta aquí tu ${nameOf(crop)}` }),
    reach: 14,
    up: 24,
    wide: 17,
    done: ({ did }) => did === Deed.Plant,
    times: 3,
  },
  water: {
    at: (now) => plot(now, Stage.Dry),
    say: () => ({ press: 'interact', text: 'Riégala: sin agua no crece' }),
    reach: 14,
    up: 24,
    wide: 17,
    done: ({ did }) => did === Deed.Water,
    times: 3,
  },
  nest: {
    at: (now) =>
      now.s.night || pick(now, OPENERS) === undefined
        ? null
        : nearest(
            nests(now).filter((one) => !isTaken(now, one)),
            now,
          ),
    say(now) {
      const crop = pick(now, OPENERS)!;
      return crop === now.crop
        ? { press: 'use', text: `Abre el nido con ${nameOf(crop)}` }
        : { press: keyOf(now, crop), text: `Elige ${nameOf(crop)} para el nido` };
    },
    reach: 60,
    up: 34,
    wide: 20,
    done: ({ did }) => did === Deed.Use,
  },
  shoot: {
    at: (now) => nearest(pests(now.s), now, CLOSE),
    say: () => ({ press: 'fire', text: 'Dispara a los parásitos' }),
    warns: true,
    moves: true,
    reach: 90,
    up: 30,
    wide: 15,
    // By day until there is none left: one that is only hurt goes on biting.
    done: (then) =>
      then.s.night
        ? fires(then)
        : [Deed.Fire, Deed.Use].includes(then.last as 1 | 2) &&
          nearest(pests(then.before), then, CLOSE) !== null &&
          nearest(pests(then.s), then, CLOSE) === null,
    times: 3,
    brave: true,
  },
  // Nobody has to find out with the first of them on top which key it is.
  dusk: {
    at: (now) => (!now.s.night && now.s.clock > DUSK && !now.knows('shoot') ? now : null),
    say: () => ({ press: 'fire', text: 'Dispara a lo que venga de noche' }),
    warns: true,
    reach: Infinity,
    up: 40,
    wide: 0,
    // It says less than the other one.
    done: ({ knows }) => knows('shoot'),
    reads: 4,
  },
  harvest: {
    at: (now) => plot(now, Stage.Ripe),
    say: () => ({ press: 'interact', text: 'Cosecha: ya está madura' }),
    reach: 14,
    up: 44,
    wide: 17,
    done: ({ did }) => did === Deed.Harvest,
    times: 3,
  },
  hungry: {
    // It does not change its mind with each thing it eats. With nothing left to give it, what is ripe comes first.
    at(now) {
      if (now.s.food >= (now.kept ? SATED : HUNGRY)) return null;
      const ripe = plot(now, Stage.Ripe, Stage.Restless);
      // Whoever is on their way to it goes on, though somebody else brings something.
      if (ripe !== null && ripe === now.kept) return ripe;
      return eats(now) ? MOUTH : (ripe ?? plot(now, Stage.Dry, Stage.Empty));
    },
    say(now) {
      const stage = now.s.plots[PLOTS.findIndex((at) => at === now.kept)]?.stage;
      if (stage !== Stage.Ripe && stage !== Stage.Restless && eats(now))
        return asks(now, 'Dame más %, o me pararé', 'Dame más, o me pararé');
      const what = stage === Stage.Empty ? 'Planta más' : stage === Stage.Dry ? 'Riega esa' : 'Cosecha algo';
      return { press: 'interact', text: `${what}, que tengo hambre` };
    },
    warns: true,
    reach: 14,
    up: 44,
    wide: 22,
    // The food comes with the news, and what this player does, before.
    done: ({ last, asked, before, s }) => asked && last === Deed.Feed && before.food < SATED && s.food >= SATED,
    times: 3,
  },
  heart: {
    at: ({ s }) => (s.night && pests(s).length > 0 ? HEART : null),
    say: ({ knows }) => ({ press: knows('shoot') ? null : 'fire', text: 'Defiende mi corazón hasta que amanezca' }),
    warns: true,
    reach: 100,
    up: 46,
    wide: 34,
    done: (then) => then.s.night && fires(then) && far(HEART, then.x, then.y) < 140,
    times: 6,
    brave: true,
  },
  spent: {
    at: (now) => (now.knows('nest') ? now : null),
    say: () => ({ press: null, text: 'Lo que disparas, yo no lo como' }),
    reach: Infinity,
    up: 40,
    wide: 0,
    done: () => false,
    reads: 4,
  },
  restless: {
    at: (now) => plot(now, Stage.Restless),
    say: () => ({ press: 'interact', text: '¡Ahora! Da el doble, o despierta' }),
    warns: true,
    reach: 14,
    up: 70,
    wide: 18,
    done: (then) =>
      then.last === Deed.Harvest &&
      PLOTS.some(
        (at, i) =>
          then.before.plots[i]?.stage === Stage.Restless &&
          then.s.plots[i]?.stage === Stage.Empty &&
          far(at, then.x, then.y) < 40,
      ),
  },
  full: {
    at: (now) => (eats(now) && overflows(now) ? MOUTH : null),
    say(now) {
      const { press } = asks(now, '', '');
      return { press, text: 'Almacén lleno: dame de comer o dispara' };
    },
    warns: true,
    reach: MOUTH.r - 8,
    up: 34,
    wide: 26,
    done: (then) => [Deed.Feed, Deed.Use].includes(then.did as 2 | 7) && overflows({ ...then, s: then.before }),
  },
  awakened: {
    at: (now) => nearest([...now.s.enemies.values()].filter(isLoose), now, CLOSE),
    say: () => ({ press: 'fire', text: 'Mátala: deja el triple y savia' }),
    warns: true,
    moves: true,
    reach: 90,
    up: 44,
    wide: 20,
    done: ({ s }) => s.events.some(({ type, a }) => type === Ev.Kill && ENEMIES[a as EnemyKind].family === 'awakened'),
    times: 2,
    brave: true,
  },
  fallen: {
    at: (now) =>
      nearest(
        now.s.players.filter((p) => p.id !== now.me.id && p.downed && !p.absent),
        now,
      ),
    say: () => ({ press: null, text: 'Quédate a su lado y se levantará' }),
    warns: true,
    reach: 16,
    up: 34,
    wide: 16,
    done: ({ s, x, y }) => s.events.some((e) => e.type === Ev.Revive && far(e, x, y) < 40),
    brave: true,
  },
};

/** What happens at any moment. The first one with an occasion is said. */
const ANY_MOMENT: readonly LessonName[] = [
  'fallen',
  'restless',
  'awakened',
  // The key goes before what it is for.
  'shoot',
  'heart',
  'dusk',
  'hungry',
  'full',
];
/** And the first day. */
const FIRST_DAY: readonly LessonName[] = [
  'feed',
  // One after another: what is planted waits for its water, and there it is.
  'water',
  'plant',
  'nest',
  'harvest',
  'spent',
];
export const ORDER: readonly LessonName[] = [...ANY_MOMENT, ...FIRST_DAY];
/** The third of a group starts with the nest, while the rest feed and plant: with the same for all, it goes hungry. */
const NEST_FIRST: readonly LessonName[] = [...new Set<LessonName>([...ANY_MOMENT, 'nest', ...FIRST_DAY])];
/** By their place among those who play, which everybody sees the same. */
export const orderOf = ({ s, me }: Pick<Now, 's' | 'me'>): readonly LessonName[] =>
  s.players.filter(({ id, absent }) => !absent && id < me.id).length === 2 ? NEST_FIRST : ORDER;

export const isOn = ({ phase }: Pick<Snapshot, 'phase'>): boolean => phase === Phase.Playing;
