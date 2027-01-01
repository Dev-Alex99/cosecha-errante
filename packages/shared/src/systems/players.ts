import { DT, PLAYER, sec } from '../config.ts';
import { CROPS, Guest, slingshot } from '../content/index.ts';
import { USES } from '../content/minds/index.ts';
import { canUseCrop, helps } from '../crew.ts';
import { Deed, Ev, Leg, type Player } from '../entities.ts';
import { Btn, Did, Grip, createMover, gripped, stepMover, type PlayerInput } from '../movement.ts';
import { hush, stepSong } from '../song.ts';
import { interact } from './plots.ts';
import type { Traveller } from '../saved.ts';
import type { World } from '../world.ts';

/** As everybody starts, around the heart. */
export function createPlayer(id: number): Player {
  const angle = (id / 4) * Math.PI * 2 + Math.PI / 4;
  return {
    id,
    mover: createMover(Math.cos(angle) * 44, Math.sin(angle) * 44),
    aim: 0,
    crop: 0,
    hp: PLAYER.hp,
    invuln: 0,
    interactCd: 0,
    grip: Grip.Open,
    downed: false,
    downT: 0,
    revive: 0,
    moving: false,
    deed: Deed.None,
    deedCrop: 0,
    deedAt: 0,
    absent: false,
    kills: 0,
    guest: Guest.Usual,
    hat: null,
    still: 0,
    guarded: false,
    upgrades: [],
    offer: [],
    vote: null,
    road: null,
    ready: false,
  };
}

/** Whoever sits down, in the body that they left if it is one of those, with what it has but the barrow they pushed. */
export function takenBy(bodies: Player[], id: number): Player {
  const at = bodies.findIndex((body) => body.id === id);
  if (at < 0) return createPlayer(id);
  const [left] = bodies.splice(at, 1);
  return {
    ...left,
    mover: { ...left.mover, loadT: 0 },
    kills: 0,
    moving: false,
    absent: false,
    vote: null,
    road: null,
    ready: false,
  };
}
/** The body of whoever was in a journey that was kept. */
export const bodyOf = ({ offer, ...one }: Traveller): Player => ({
  ...createPlayer(one.id),
  ...one,
  offer: [...offer],
  downed: one.hp === 0,
});

/** What one input of a player who is there does. */
export function act(w: World, p: Player, input: PlayerInput): void {
  p.crop = w.seeds.find((crop) => crop === input.crop) ?? w.seeds[0];
  p.grip = gripped(p.grip, input.buttons);
  p.moving = input.mx !== 0 || input.my !== 0;
  if (p.downed) {
    p.moving = false;
    return;
  }

  const m = p.mover;
  const did = stepMover(m, input, w.statsOf(p.id), canUseCrop(w, p.crop), w.leg === Leg.Village);
  p.aim = Math.atan2(input.ay - m.y, input.ax - m.x);

  // Before the step that makes the tick go on, so they are seen from the next one. Of several at once, the last one.
  const next = w.tick + 1;
  if (p.moving || input.buttons !== 0) hush(w, p, next);
  if (did & Did.Dash) {
    w.begin(p, Deed.Dash, p.crop, next);
    p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
  }
  if (did & Did.Fire) {
    w.begin(p, Deed.Fire, p.crop, next);
    w.shoot(slingshot(p.aim, w.statsOf(p.id)), p.id, m.x, m.y);
  }
  if (did & Did.Use) {
    w.begin(p, Deed.Use, p.crop, next);
    w.stock[p.crop]--;
    w.chronicle().today(w).shot++;
    w.chronicle().did(p.id, 'shot');
    const crop = CROPS[p.crop];
    if (crop.volley) for (const shot of crop.volley(p, input, w.statsOf(p.id))) w.launch({ owner: p.id, ...shot });
    else USES[p.crop]!(w, p, input);
  }
  if (input.buttons & Btn.Interact && p.interactCd === 0) {
    const chore = interact(w, p);
    if (chore) w.begin(p, chore.deed, chore.crop, next);
  }
}

/** It cuts short whatever they were singing. */
export function hurt(w: World, p: Player, damage: number): void {
  p.invuln = PLAYER.hurtInvuln;
  hush(w, p);
  if (p.guarded) {
    p.guarded = false;
    return;
  }
  p.hp -= damage;
  w.emit(Ev.PlayerHurt, p.mover.x, p.mover.y, p.id);
  if (p.hp <= 0) fall(w, p);
}

/** Nobody dies: they lie there until somebody helps them, or they can get up alone. */
function fall(w: World, p: Player): void {
  p.hp = 0;
  p.downed = true;
  p.downT = 0;
  p.revive = 0;
  p.mover.run = p.mover.loadT = 0;
  w.chronicle().fell(w);
  w.begin(p, Deed.Fall);
  w.emit(Ev.Down, p.mover.x, p.mover.y, p.id);
}

export function stepPlayers(w: World): void {
  for (const p of w.players.values()) {
    if (p.absent) continue;
    if (p.invuln > 0) p.invuln--;
    if (p.interactCd > 0) p.interactCd--;
    if (!p.downed) {
      if (!w.night) p.hp = Math.min(PLAYER.hp, p.hp + w.statsOf(p.id).regen * DT);
      stepSong(w, p);
      continue;
    }
    const helpers = [...w.players.values()].filter((o) => helps(o, o.mover, p.mover));
    p.revive = helpers.length > 0 ? p.revive + 1 : Math.max(0, p.revive - 1);
    p.downT++;
    const alone = p.downT >= PLAYER.selfReviveTicks;
    if (p.revive >= PLAYER.reviveTicks || alone) {
      if (alone && p.revive < PLAYER.reviveTicks) w.hurtBeast(PLAYER.selfReviveBeastCost, 'alone');
      if (p.revive >= PLAYER.reviveTicks) for (const { id } of helpers) w.chronicle().did(id, 'raised');
      p.downed = false;
      p.hp = PLAYER.hp / 2;
      p.invuln = sec(1.5);
      w.begin(p, Deed.Rise);
      w.emit(Ev.Revive, p.mover.x, p.mover.y, p.id);
    }
  }
}

export const vulnerable = (p: Player): boolean => !p.absent && !p.downed && p.invuln === 0;
