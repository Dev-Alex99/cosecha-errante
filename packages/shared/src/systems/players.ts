import { DT, PLAYER, sec } from '../config.ts';
import { CROPS, Crop, isCrop, slingshot } from '../content/index.ts';
import { Ev, Phase, type Player } from '../entities.ts';
import { Btn, Did, stepMover, type PlayerInput } from '../movement.ts';
import { computeStats } from '../stats.ts';
import type { World } from '../world.ts';
import { interact } from './plots.ts';

/** What one input of a player who is there does. */
export function act(w: World, p: Player, input: PlayerInput): void {
  p.crop = isCrop(input.crop) ? input.crop : Crop.Corn;
  p.moving = input.mx !== 0 || input.my !== 0;
  if (p.downed) {
    p.moving = false;
    return;
  }

  const m = p.mover;
  const did = stepMover(m, input, computeStats(p.upgrades), canUseCrop(w, p.crop));
  p.aim = Math.atan2(input.ay - m.y, input.ax - m.x);

  if (did & Did.Dash) {
    p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
    w.emit(Ev.Dash, m.x, m.y, p.id);
  }
  if (did & Did.Fire) {
    w.shoot(slingshot(p.aim), p.id, m.x, m.y);
    w.emit(Ev.Shoot, m.x, m.y, p.id);
  }
  if (did & Did.Use) {
    w.stock[p.crop]--;
    CROPS[p.crop].use(w, p, input);
  }
  if (input.buttons & Btn.Interact && p.interactCd === 0) interact(w, p);
}

export function stepPlayers(w: World): void {
  for (const p of w.players.values()) {
    if (p.absent) continue;
    if (p.invuln > 0) p.invuln--;
    if (p.interactCd > 0) p.interactCd--;
    if (!p.downed) {
      if (!w.night) p.hp = Math.min(PLAYER.hp, p.hp + PLAYER.dayRegenPerSec * DT);
      continue;
    }
    let helped = false;
    for (const o of w.players.values()) {
      if (o.downed || o.absent) continue;
      if (Math.hypot(o.mover.x - p.mover.x, o.mover.y - p.mover.y) < PLAYER.reviveRange) helped = true;
    }
    p.revive = helped ? p.revive + 1 : Math.max(0, p.revive - 1);
    p.downT++;
    const alone = p.downT >= PLAYER.selfReviveTicks;
    if (p.revive >= PLAYER.reviveTicks || alone) {
      if (alone && p.revive < PLAYER.reviveTicks) w.hurtBeast(PLAYER.selfReviveBeastCost);
      p.downed = false;
      p.hp = PLAYER.hp / 2;
      p.invuln = sec(1.5);
      w.emit(Ev.Revive, p.mover.x, p.mover.y, p.id);
    }
  }
}

/** Crops are only spent in a game under way. The client predicts with this same rule. */
export function canUseCrop(w: { phase: number; stock: readonly number[] }, crop: number): boolean {
  return w.phase === Phase.Playing && w.stock[crop] > 0;
}

export const vulnerable = (p: Player): boolean => !p.absent && !p.downed && p.invuln === 0;
