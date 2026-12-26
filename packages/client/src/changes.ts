import { Ev, PICKUP, Phase, SHOTS, type PlayerView, type Snapshot } from '@ce/shared';
import type { Act } from './entities/card.ts';
import { beast } from './entities/beast.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from './entities/index.ts';
import { COMINGS } from './entities/player.ts';

/** Something that no event tells, but that can be known by comparing what the server says with what it said before. */
export interface Change {
  act: Act;
  x: number;
  y: number;
  /** The kind of whatever changes: its crop, its shot, the number of the player. */
  a: number;
  /** The enemy that has just been born. */
  born?: number;
}

/** Part of its life in which what lies on the ground is about to disappear: 5 of its 25 seconds. */
export const LAST = 0.2;
/** What the byte that brings its life can hide, in ticks. */
const LIFE_STEP = Math.ceil(PICKUP.life / 255);
/** More than hunger takes between two news, however long they take. Raising someone who is alone costs more. */
const PAIN = 5;
/** Where a shot is now and where it hit, at most. */
const NEAR = 40;

/** What has changed from `a` to `b`, which came right after it. */
export function changesBetween(a: Snapshot, b: Snapshot): Change[] {
  const all: Change[] = [];
  comings(a, b, all);
  // Another game: what there is now has nothing to do with what there was.
  if (a.phase === b.phase || a.phase === Phase.Playing) {
    births(a, b, all);
    loot(a, b, all);
    shots(a, b, all);
    ofBeast(a, b, all);
  }
  return all;
}

function comings(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act, { id, x, y }: PlayerView): void => void all.push({ act, x, y, a: id });
  for (const p of b.players) {
    const before = a.players.find(({ id }) => id === p.id);
    if (!before) add(COMINGS.join, p);
    else if (before.absent !== p.absent) add(p.absent ? COMINGS.lost : COMINGS.back, p);
  }
  for (const p of a.players) if (!b.players.some(({ id }) => id === p.id)) add(COMINGS.leave, p);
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

/** Those that ran out in the air. Those that land have their own event. */
function shots(a: Snapshot, b: Snapshot, all: Change[]): void {
  for (const { id, kind, x, y, life } of a.shots.values())
    if (
      !b.shots.has(id) &&
      !SHOTS[kind].land &&
      life <= b.tick - a.tick &&
      !happenedNear(b, x, y, Ev.Hit, Ev.PlayerHurt)
    )
      all.push({ act: SHOT_CARDS[kind].spent, x, y, a: kind });
}

function ofBeast(a: Snapshot, b: Snapshot, all: Change[]): void {
  const add = (act: Act): void => void all.push({ act, x: 0, y: 0, a: 0 });
  if (a.phase === Phase.Playing && a.walk === 0 && b.walk > 0) add(beast.go);
  // The blows against the heart have their own event.
  if (a.beastHp - b.beastHp > PAIN && !b.events.some(({ type }) => type === Ev.HeartHurt)) add(beast.pain);
}

const happenedNear = ({ events }: Snapshot, x: number, y: number, ...types: number[]): boolean =>
  events.some((e) => types.includes(e.type) && Math.hypot(e.x - x, e.y - y) < NEAR);
