import {
  BED_PLOTS,
  DAY_TICKS,
  ENEMIES,
  Ev,
  LAST_NIGHT,
  Leg,
  PICKUP,
  PLOTS,
  PLOTS_OPEN,
  Phase,
  SHOTS,
  heightTo,
  hitReach,
  isLastStretch,
  type EnemyKind,
  type PlayerView,
  type RunState,
  type Snapshot,
  TICK_RATE,
} from '@ce/shared';
import { CONTENT_NEWS, bossOf } from './alerts.ts';
import type { Act } from './entities/card.ts';
import { aimByte } from './entities/aim.ts';
import { HEART, beast } from './entities/beast.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from './entities/index.ts';
import { BED, BED_EVERY, BED_NEWS, BED_OPENS, EXTRA_BED_NEWS } from './entities/land.ts';
import { assaultText, climbers, pass, passedBetween, sideOf, type News } from './entities/pass.ts';
import { COMINGS } from './entities/player.ts';
import type { Hud } from './hud.ts';
import type { Cast } from './render/cast.ts';

/** Which part of the journey it is. */
type Where = Pick<RunState, 'stretch'>;
const START: Where = { stretch: 0 };

/** Something that no event tells, but that can be known by comparing what the server says with what it said before. */
export interface Change {
  act: Act;
  x: number;
  y: number;
  /** The kind of whatever changes: its crop, its shot, the number of the player. */
  a: number;
  /** The enemy that has just been born. */
  born?: number;
  /** The first of the beds that open now. */
  beds?: number;
  /** What the screen says about it, and for how many seconds. */
  news?: News;
  /** What it teaches, if nothing more urgent is being said. */
  tip?: string;
}

/** Only words. */
const UNSEEN: Act = { show: null, clip: null, sound: 'silent' };

/** Seconds that a boss with `quiet` has to fall apart before the dawn is written where it stands. */
const FALLS = 1.5;

/** Part of its life in which what lies on the ground is about to disappear: 5 of its 25 seconds. */
export const LAST = 0.2;
/** What the byte that brings its life can hide, in ticks. */
const LIFE_STEP = Math.ceil(PICKUP.life / 255);
/** More than hunger takes between two news, however long they take. Raising someone who is alone costs more. */
const PAIN = 5;
/** Ticks that the light takes, and those until the next news. */
const LIT = LAST_NIGHT.sunrise.from + LAST_NIGHT.sunrise.lasts + 4;
/** Where a shot is now and where it hit, at most. */
const NEAR = 40;

/** What has changed from `a` to `b`, which came right after it, and `where` it is by then. */
export function changesBetween(a: Snapshot, b: Snapshot, where: Where = START): Change[] {
  const all: Change[] = [];
  comings(a, b, all);
  // Every game starts with it content, and it shows. Later it is because of what it has been given, and then it is said.
  if (b.phase === Phase.Playing && a.phase !== Phase.Playing && b.content) all.push(change(beast.pleased));
  beds(a, b, all);
  // Otherwise it is another game: what there is now has nothing to do with what there was.
  if (a.phase === Phase.Playing) {
    births(a, b, all);
    loot(a, b, all);
    shots(a, b, all);
    ofBeast(a, b, all);
    ofPass(a, b, isLastStretch(where), all);
    ofBoss(a, b, all);
  }
  if (isLit(b)) for (const { type, x, y } of b.events) if (type === Ev.Kill) all.push({ act: pass.sunned, x, y, a: 0 });
  return all;
}

/** Whether the light that a pass lets in is still going over the shell, which kills whoever it reaches. */
const isLit = ({ phase, leg, clock }: Snapshot): boolean =>
  phase === Phase.Won || (leg === Leg.Descent && clock * DAY_TICKS <= LIT);

function comings(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act, { id, x, y }: PlayerView): void => void all.push({ act, x, y, a: id });
  for (const p of b.players) {
    const before = a.players.find(({ id }) => id === p.id);
    if (!before) add(COMINGS.join, p);
    else if (before.absent !== p.absent) add(p.absent ? COMINGS.lost : COMINGS.back, p);
  }
  for (const p of a.players) if (!b.players.some(({ id }) => id === p.id)) add(COMINGS.leave, p);
}

/** Each game starts with those of a single player, and the rest open in front of everybody. */
function beds(a: Snapshot, b: Snapshot, all: Change[]): void {
  if (b.phase !== Phase.Playing) return;
  const before = a.phase === Phase.Playing ? a.plots.length : PLOTS_OPEN[0];
  let after = 0;
  for (let i = before; i < b.plots.length; i += BED_PLOTS) {
    after = ((i - before) / BED_PLOTS) * BED_EVERY;
    const change: Change = { act: { ...BED_OPENS, after }, ...PLOTS[i + 1], a: 0 };
    if (after === 0) change.beds = i / BED_PLOTS;
    all.push(change);
  }
  // At the start everybody is looking, and nothing else has happened yet.
  if (a.phase !== Phase.Playing || b.plots.length <= before) return;
  const news = b.players.length > a.players.length ? BED_NEWS : EXTRA_BED_NEWS;
  all.push({ act: { ...UNSEEN, after: after + BED.lasts }, x: 0, y: 0, a: 0, news: [news] });
}

/** Opens them and says it, but never while there is one opening: the words would be on top of it. */
export class BedNews {
  private openedAt = -Infinity;

  tell(cast: Pick<Cast, 'bedsOpen'>, hud: Hud, change: Pick<Change, 'beds' | 'news' | 'tip'>, tick: number): void {
    const { beds, news, tip } = change;
    if (beds !== undefined) {
      this.openedAt = tick;
      cast.bedsOpen(beds);
      hud.unsay(BED_NEWS);
      hud.unsay(EXTRA_BED_NEWS);
      hud.unsay(CONTENT_NEWS);
    }
    // What was going to be said of those before is left to the ones that open now, which bring their own.
    const opening = tick >= this.openedAt && tick < this.openedAt + BED.lasts;
    if (opening) return;
    if (news) hud.banner(...news);
    if (tip) hud.tip(tip);
  }
}

function births(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (const { id, kind, x, y } of b.enemies.values()) {
    if (a.enemies.has(id)) continue;
    // What is seen of it is its own body, and not something at that place.
    all.push({ act: { show: null, clip: null, sound: ENEMY_CARDS[kind].birth.sound }, x, y, a: kind, born: id });
  }
}

function loot(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (const { id, crop, x, y, life } of b.pickups.values()) {
    const before = a.pickups.get(id),
      { drop, expiring } = CROP_CARDS[crop].pickup;
    if (!before) all.push({ act: drop, x, y, a: crop });
    else if (before.life >= LAST && life < LAST) all.push({ act: expiring, x, y, a: crop });
  }
  for (const { id, crop, x, y, life } of a.pickups.values())
    if (!b.pickups.has(id) && life * PICKUP.life <= b.tick - a.tick + LIFE_STEP && !happenedNear(b, x, y, Ev.Pickup))
      all.push({ act: CROP_CARDS[crop].pickup.lost, x, y, a: crop });
}

/** Those that ran out in the air, and those that went through somebody. Those that land have their own event. */
function shots(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (const { kind, x, y, life } of a.shots.values())
    if (!SHOTS[kind].land && life <= b.tick - a.tick && !happenedNear(b, x, y, Ev.Hit, Ev.PlayerHurt))
      all.push({ act: SHOT_CARDS[kind].spent, x, y, a: kind });
  for (const s of b.shots.values()) {
    const { through } = SHOT_CARDS[s.kind];
    if (!through) continue;
    // One that has just left comes from whoever fired it, and may have started inside somebody.
    const before = a.shots.get(s.id),
      from = before ?? b.players.find(({ id }) => id === s.owner);
    if (!from) continue;
    const dx = s.x - from.x,
      dy = s.y - from.y,
      far = Math.hypot(dx, dy) || 1;
    for (const e of b.events) {
      if (e.type !== Ev.Hit) continue;
      const reach = hitReach(e.target as EnemyKind),
        def = ENEMIES[e.target as EnemyKind];
      // Somebody tall is hit at the height of the shot.
      const ey = from.y + heightTo(def, e.y - from.y);
      // It has got to them since the last news, and not before.
      const along = ((e.x - from.x) * dx + (ey - from.y) * dy) / far;
      const aside = Math.hypot(e.x - from.x - (dx / far) * along, ey - from.y - (dy / far) * along);
      const enters = along - Math.sqrt(Math.max(0, reach ** 2 - aside ** 2));
      if (aside >= reach || enters > far || (before ? enters < 0 : along < 0)) continue;
      const out = along + def.radius;
      const angle = aimByte(Math.atan2(dy, dx));
      all.push({ act: through, x: from.x + (dx / far) * out, y: from.y + (dy / far) * out, a: angle });
      break;
    }
  }
}

const change = (act: Act, y = 0): Change => ({ act, x: 0, y, a: 0 });

function ofBeast(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act, y = 0): void => void all.push(change(act, y));
  if (a.walk === 0 && b.walk > 0) add(beast.go);
  if (a.content && !b.content) add(beast.sigh);
  if (!a.content && b.content && b.phase === Phase.Playing) all.push({ ...change(beast.pleased), tip: CONTENT_NEWS });
  if (b.beastHp > a.beastHp) add(beast.heal, HEART);
  // The blows against the heart have their own event.
  if (a.beastHp - b.beastHp > PAIN && !b.events.some(({ type }) => type === Ev.HeartHurt)) add(beast.pain);
}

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
      // What is seen may wait, and it is said at once.
    } else all.push({ ...change(UNSEEN), news: comes ?? news }, change(passed.act));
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

const happenedNear = ({ events }: Snapshot, x: number, y: number, ...types: number[]): boolean =>
  events.some((e) => types.includes(e.type) && Math.hypot(e.x - x, e.y - y) < NEAR);
