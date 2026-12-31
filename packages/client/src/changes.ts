import {
  BED_PLOTS,
  ENEMIES,
  Ev,
  PLOTS,
  PLOTS_OPEN,
  Phase,
  SHOTS,
  heightTo,
  hitReach,
  type EnemyKind,
  type GameEvent,
  type PlayerView,
  type Snapshot,
} from '@ce/shared';
import { CONTENT_NEWS } from './alerts.ts';
import type { Act } from './entities/card.ts';
import { aimByte } from './entities/aim.ts';
import { HEART, beast } from './entities/beast.ts';
import { freezes, thaws } from './entities/ice.ts';
import { SPOILS } from './entities/events.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from './entities/index.ts';
import { BED, BED_EVERY, BED_NEWS, BED_OPENS, EXTRA_BED_NEWS } from './entities/land.ts';
import type { News } from './entities/pass.ts';
import { CLIMBS, COMINGS } from './entities/player.ts';
import type { Hud } from './hud.ts';
import type { Cast } from './render/cast.ts';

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
export const UNSEEN: Act = { show: null, clip: null, sound: 'silent' };

/** More than hunger takes between two news, however long they take. Raising someone who is alone costs more. */
const PAIN = 5;
/** Where a shot is now and where it hit, at most. */
const NEAR = 40;
/** Where a boss falls and what it leaves, at most: it is the widest of all. */
const SPOILS_NEAR = 90;

/** What has changed from `a` to `b`, which came right after it. Of a pass and of its boss, see passing.ts. */
export function changesBetween(a: Snapshot, b: Snapshot): Change[] {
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
    ofIce(a, b, all);
  }
  return all;
}

function comings(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act, { id, x, y }: PlayerView): void => void all.push({ act, x, y, a: id });
  for (const p of b.players) {
    const before = a.players.find(({ id }) => id === p.id);
    // Into a room they come walking: see newcomers.ts.
    if (!before) add(COMINGS.join, b.phase === Phase.Lobby ? { ...p, x: CLIMBS } : p);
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
  const boss = b.events.find((e) => e.type === Ev.Kill && ENEMIES[e.a as EnemyKind].family === 'boss');
  let spoils = false;
  for (const { id, crop, x, y, units, going } of b.pickups.values()) {
    const before = a.pickups.get(id),
      { drop, joins, expiring } = CROP_CARDS[crop].pickup;
    if (boss && units > (before?.units ?? 0) && Math.hypot(x - boss.x, y - boss.y) < SPOILS_NEAR) {
      spoils = true;
      all.push({ act: SPOILS.heap, x, y, a: crop });
    } else if (!before) all.push({ act: drop, x, y, a: crop });
    else if (units > before.units) all.push({ act: joins, x, y, a: crop });
    if (before && going > before.going) all.push({ act: expiring, x, y, a: crop });
  }
  if (boss && spoils) all.push({ act: SPOILS.boss, x: boss.x, y: boss.y, a: 0 });
  for (const { id, crop, x, y, going } of a.pickups.values())
    if (going > (b.pickups.get(id)?.going ?? 0) && !happenedNear(b, x, y, Ev.Pickup))
      all.push({ act: CROP_CARDS[crop].pickup.lost, x, y, a: crop });
}

/** Those that ran out in the air, and those that went through somebody. Those that land have their own event. */
function shots(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (const { id, kind, x, y, life } of a.shots.values()) {
    const { spent, lands } = SHOT_CARDS[kind];
    if (!SHOTS[kind].land && life <= b.tick - a.tick && !happenedNear(b, x, y, Ev.Hit, Ev.Dull, Ev.PlayerHurt))
      all.push({ act: spent, x, y, a: kind });
    const hit = lands && !b.shots.has(id) ? closeTo(b.events, x, y, Ev.Hit, Ev.Dull) : null;
    if (!lands || !hit) continue;
    const angle = Math.atan2(hit.y - y, hit.x - x),
      { radius } = ENEMIES[hit.target as EnemyKind];
    const [dx, dy] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    all.push({ act: lands, x: hit.x - dx, y: hit.y - dy, a: aimByte(angle) });
  }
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
      if (e.type !== Ev.Hit && e.type !== Ev.Dull) continue;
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

export const change = (act: Act, y = 0): Change => ({ act, x: 0, y, a: 0 });

function ofBeast(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act, y = 0): void => void all.push(change(act, y));
  if (a.walk === 0 && b.walk > 0) add(beast.go);
  if (a.content && !b.content) add(beast.sigh);
  if (!a.content && b.content && b.phase === Phase.Playing) all.push({ ...change(beast.pleased), tip: CONTENT_NEWS });
  if (b.beastHp > a.beastHp) add(beast.heal, HEART);
  // The blows against the heart have their own event.
  if (a.beastHp - b.beastHp > PAIN && !b.events.some(({ type }) => type === Ev.HeartHurt)) add(beast.pain);
}

/** What its breath reaches, and what somebody melts. */
function ofIce(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (let i = 0; i < Math.min(a.plots.length, b.plots.length); i++) {
    const { frozen } = b.plots[i];
    if (a.plots[i].frozen !== frozen) all.push({ act: frozen ? freezes : thaws, ...PLOTS[i], a: 0 });
  }
}

const closeTo = (events: Snapshot['events'], x: number, y: number, ...types: number[]): GameEvent | null =>
  events.find((e) => types.includes(e.type) && Math.hypot(e.x - x, e.y - y) < NEAR) ?? null;
const happenedNear = ({ events }: Snapshot, x: number, y: number, ...types: number[]): boolean =>
  closeTo(events, x, y, ...types) !== null;
