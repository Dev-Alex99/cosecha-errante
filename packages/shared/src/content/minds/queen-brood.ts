import { forTeam } from '../../config.ts';
import type { World } from '../../world.ts';
import type { NestMind } from '../defs.ts';
import { BROOD } from '../enemies/queen-brood.ts';
import { Nest } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter } from './moves.ts';

export const broodMind: NestMind<StateOf<typeof Nest.Brood>> = {
  /** Broken in time, nobody comes out of it. */
  crack() {},
  think(w, e) {
    if (e.state === 'laid') {
      if (e.age < BROOD.hatches) return;
      enter(e, 'open');
      Object.assign(e, { hp: e.maxHp, burn: 0, cooldown: 0 });
    }
    if (e.cooldown === 0) w.hatch(e);
  },
};

export function lay(w: World, x: number, y: number): void {
  const e = w.spawnEnemy(Nest.Brood, x, y);
  if (e) e.brood = forTeam(BROOD.holds[w.difficulty], w.activePlayers());
}
