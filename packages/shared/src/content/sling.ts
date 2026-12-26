import { PEBBLE } from '../config.ts';
import type { ShotBirth, ShotDef } from './defs.ts';
import { Shot } from './ids.ts';

export const pebble: ShotDef = { predicted: true };

/** What everybody can always fire. The client predicts it with this same function. */
export function slingshot(aim: number): ShotBirth {
  const { speed, life, damage } = PEBBLE;
  return { kind: Shot.Pebble, angle: aim, speed, life, damage };
}
