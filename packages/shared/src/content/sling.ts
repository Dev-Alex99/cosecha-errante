import { PEBBLE } from '../config.ts';
import type { PlayerStats } from '../stats.ts';
import type { ShotBirth, ShotDef } from './defs.ts';
import { Shot } from './ids.ts';

export const pebble: ShotDef = { predicted: true };
/** The same stone, when it hits harder: whoever sees it coming knows. */
export const oakStone: ShotDef = { predicted: true };

/** What everybody can always fire. The client predicts it with this same function. */
export function slingshot(aim: number, { stoneDamage }: PlayerStats): ShotBirth {
  const { speed, life, damage } = PEBBLE;
  const kind = stoneDamage > damage ? Shot.OakStone : Shot.Pebble;
  return { kind, angle: aim, speed, life, damage: stoneDamage };
}
