import {
  DAY_TICKS,
  Ev,
  LAST_NIGHT,
  Leg,
  Phase,
  TICK_RATE,
  isLastStretch,
  type EnemyKind,
  type RunState,
  type Snapshot,
} from '@ce/shared';
import { bossOf } from './alerts.ts';
import { UNSEEN, change, type Change } from './changes.ts';
import { ENEMY_CARDS } from './entities/index.ts';
import { assaultText, climbers, pass, passedBetween, sideOf } from './entities/passing.ts';

// What no event tells of a pass, of its last night and of its boss, as changes.ts does with the rest. It arrives with its
// own part of the code (parts/pass.ts), and until then nothing is said of it.

/** Which part of the journey it is. */
type Where = Pick<RunState, 'stretch'>;
const START: Where = { stretch: 0 };

/** Seconds that a boss with `quiet` has to fall apart before the dawn is written where it stands. */
const FALLS = 1.5;

/** Ticks that the light takes, and those until the next news. */
const LIT = LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts + 4;
/** What has changed from `a` to `b`, which came right after it, and `where` it is by then. */
export function passing(a: Snapshot, b: Snapshot, where: Where = START): Change[] {
  const all: Change[] = [];
  if (a.phase === Phase.Playing) {
    ofPass(a, b, isLastStretch(where), all);
    ofBoss(a, b, all);
  }
  if (isLit(b)) for (const { type, x, y } of b.events) if (type === Ev.Kill) all.push({ act: pass.sunned, x, y, a: 0 });
  return all;
}

/** Whether the light that a pass lets in is still going over the shell, which kills whoever it reaches. */
const isLit = ({ phase, leg, clock }: Snapshot): boolean =>
  phase === Phase.Won || (leg === Leg.Descent && clock * DAY_TICKS <= LIT);

/** Seconds that the dawn waits to be said, if a boss with `quiet` has just fallen. */
export const fallsFor = (a: Snapshot, b: Snapshot): number =>
  // The fire or a plant kills it a tick before the dawn, and that can be another snapshot.
  [...a.events, ...b.events].some((e) => e.type === Ev.Kill && ENEMY_CARDS[e.a as EnemyKind].words?.quiet) ? FALLS : 0;

/** Where the journey is, and the next assault, which may come from a side that is not on the screen. */
function ofPass(a: Snapshot, b: Snapshot, last: boolean, all: Change[]): void {
  const passed = b.phase === Phase.Playing ? passedBetween(a, b, last) : null;
  if (passed) {
    const boss = passed.act === pass.lastNight ? bossOf(b) : null,
      comes = boss && ENEMY_CARDS[boss.kind].words?.comes;
    const { news } = passed,
      falls = passed.act === pass.opens ? fallsFor(a, b) : 0;
    if (falls > 0) {
      // Until then, not even that a new day begins.
      all.push({ ...change(passed.act), news: ['', 0] });
      const [text, seconds = 0, word] = news;
      all.push({ ...change({ ...UNSEEN, after: falls * TICK_RATE }), news: [text, seconds - falls, word] });
    } else all.push({ ...change(passed.act), news: comes ?? news });
  }
  const coming = b.events.filter(({ type }) => type === Ev.Assault),
    boss = bossOf(b),
    fronts = coming.filter(({ a: kind }) => kind !== boss?.kind),
    back = coming.find(({ a: kind }) => kind === boss?.kind);
  if (fronts.length > 0 && !(boss && ENEMY_CARDS[boss.kind].words?.quiet))
    all.push({ ...change(UNSEEN), news: [assaultText(fronts), 2] });
  // Said last, which is what stays: it matters more than who else comes.
  if (boss && back) {
    const { words, returns = UNSEEN, feet = 0 } = ENEMY_CARDS[boss.kind],
      name = words?.name ?? '';
    all.push({ act: returns, x: back.x, y: back.y + feet, a: 0, news: [`¡Vuelve ${name} por ${sideOf(back)}!`, 2] });
  }
  all.push(...fronts.flatMap(climbers));
}

/** The night should be over and is not. What a boss does is explained by `bossTip`. */
function ofBoss(a: Snapshot, b: Snapshot, all: Change[]): void {
  const now = bossOf(b);
  if (now && a.clock < 1 && b.clock === 1) all.push({ ...change(UNSEEN), news: ENEMY_CARDS[now.kind].words?.rages });
}
