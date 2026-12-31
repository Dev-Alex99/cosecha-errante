import { PLAYER } from './config.ts';
import { Phase } from './entities.ts';
import { hypot } from './hypot.ts';

// What a player can do, asked on the server and in the client.

/** Whether standing there raises whoever fell at (x, y). The client says with it who is helping whom. */
export const helps = (
  helper: { downed: boolean; absent: boolean },
  at: { x: number; y: number },
  { x, y }: { x: number; y: number },
): boolean => !helper.downed && !helper.absent && hypot(at.x - x, at.y - y) < PLAYER.reviveRange;

/** Crops are only spent in a game under way. The client predicts with this same rule. */
export function canUseCrop(w: { phase: number; stock: readonly number[] }, crop: number): boolean {
  return w.phase === Phase.Playing && w.stock[crop] > 0;
}
